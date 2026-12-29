# Especificación de Seguridad Firestore — La Viña Dulce (Phase 0)

## 1. Invariantes de Datos (Data Invariants)
1. **Autenticación y Verificación Obligatoria**: Ninguna operación de lectura o escritura se permite sin `request.auth != null && request.auth.token.email_verified == true`.
2. **Aislamiento de PII del Cliente**: Los pedidos (`/orders/{orderId}`) contienen datos personales (`customer.name`, `customer.phone`, `customer.idNumber`). Solo el administrador verificado (`geomunoz@gmail.com` o `/admins/{uid}`) o el creador original (`createdByUid == request.auth.uid`) pueden leer (`get`, `list`) o actualizar sus propios pedidos.
3. **Integridad de Identidad e Inmutabilidad**: Al crear un pedido, `createdByUid` debe coincidir exactamente con `request.auth.uid`. Tras su creación, `createdByUid`, `orderNumber`, `createdAt` y `serverCreatedAt` son inmutables.
4. **Integridad Temporal (Server Timestamps)**: `serverCreatedAt` y `serverUpdatedAt` deben coincidir estrictamente con `request.time`.
5. **Bloqueo de Estados Terminales y Anulación Auditada**:
   - Un pedido en estado `'cancelado'` o `'entregado'` no puede ser modificado por usuarios no administradores.
   - Para anular un pedido (`status == 'cancelado'`), es obligatorio incluir `cancellationReason` (>= 4 caracteres), `cancelledBy` y `cancelledAt`, conservando el registro original sin borrarlo.
6. **Edición Auditada y Bloqueo en Producción por Rol**:
   - Solo usuarios con rol `admin` o `vendedor` pueden editar detalles de pedidos; usuarios no administradores requieren incluir el registro de auditoría en `historial_cambios` (máximo 50 entradas).
   - Cuando un pedido ya está en curso (`en_produccion`, `en_horneado`, `en_decoracion`, `control_calidad`, `listo_despacho`), los no administradores no pueden modificar `deliveryDate`, `deliveryTime`, dimensiones (`cake.portions`, `cake.cakeCount`, `cake.moldType`, `cake.shape`) ni `financials.totalValue`.
7. **Límites Volumétricos y Sin Campos Fantasma**: Todas las cadenas tienen `.size()` explícito, las listas (`fillings <= 10`, `statusHistory <= 30`, `historial_cambios <= 50`) están estrictamente acotadas, y los esquemas validan `keys().hasAll(...)` y `keys().hasOnly(...)`.

## 2. Los 12 Payloads Maliciosos ("Dirty Dozen")
1. **Unauthenticated Create**: Crear un pedido sin `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: Intentar listar todos los pedidos con `email: 'geomunoz@gmail.com'` pero `email_verified: false` -> `PERMISSION_DENIED`.
3. **Blanket List Scraping by Stranger**: Otro usuario autenticado llama `list /orders` sin `where('createdByUid', '==', uid)` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Usuario B intenta `get /orders/{orderId}` creado por Usuario A -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: Usuario A envía `createdByUid: 'otro-usuario-uid'` al crear un pedido -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Enviar un campo fantasma (`isApprovedFree: true`) al crear o actualizar `/orders/{orderId}` -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Intentar crear `/orders/${'a'.repeat(300)}` o con caracteres inválidos (`../hack`) -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Enviar `serverCreatedAt` o `serverUpdatedAt` falsificado distinto de `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Owner Tampering**: Intentar cambiar `createdByUid` o `orderNumber` en una actualización -> `PERMISSION_DENIED`.
10. **Terminal State & In-Production Bypass**: Usuario no administrador intenta revertir un pedido con `status: 'cancelado'` o cambiar `deliveryDate` / `portions` / `totalValue` cuando el pedido ya está `'en_produccion'` o `'listo_despacho'` -> `PERMISSION_DENIED`.
11. **Cancellation Without Justification**: Intentar cambiar `status` a `'cancelado'` sin `cancellationReason` válido -> `PERMISSION_DENIED`.
12. **Self-Assigned Admin Escalation**: Usuario no administrador intenta escribir `/admins/{uid}` o modificar `/settings/sheets_target` -> `PERMISSION_DENIED`.
