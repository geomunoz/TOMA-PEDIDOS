declare module 'esc-pos-encoder' {
  export interface EscPosEncoderOptions {
    width?: number;
    columns?: number;
    printerModel?: string;
    language?: 'esc-pos';
    codepageMapping?: 'epson' | 'epson/legacy' | 'bixolon' | 'citizen' | 'star' | 'xprinter' | Record<string, number>;
    codepageCandidates?: string[] | null;
    feedBeforeCut?: number;
    newline?: string;
    imageMode?: 'column' | 'raster';
    embedded?: boolean;
    debug?: boolean;
  }

  export interface EscPosTableColumn {
    width: number;
    align?: 'left' | 'center' | 'right';
    verticalAlign?: 'top' | 'bottom';
    marginLeft?: number;
    marginRight?: number;
  }

  export interface EscPosBoxOptions {
    style?: 'single' | 'double' | 'none';
    width?: number;
    align?: 'left' | 'center' | 'right';
    marginLeft?: number;
    marginRight?: number;
    paddingLeft?: number;
    paddingRight?: number;
  }

  export interface EscPosRuleOptions {
    style?: 'single' | 'double';
    width?: number;
  }

  export default class EscPosEncoder {
    constructor(options?: EscPosEncoderOptions);
    readonly columns: number;
    readonly language: string;
    initialize(): this;
    codepage(codepage: string): this;
    text(value: string): this;
    newline(count?: number): this;
    line(value: string): this;
    underline(value?: boolean): this;
    italic(value?: boolean): this;
    bold(value?: boolean): this;
    invert(value?: boolean): this;
    width(value?: number): this;
    height(value?: number): this;
    size(widthOrPreset: number | 'normal' | 'small', height?: number): this;
    font(font: 'A' | 'B' | 'C' | 'D' | 'E'): this;
    align(alignment: 'left' | 'center' | 'right'): this;
    table(
      columns: EscPosTableColumn[],
      rows: Array<Array<string | ((encoder: EscPosEncoder) => void)>>
    ): this;
    rule(options?: EscPosRuleOptions): this;
    box(
      options: EscPosBoxOptions,
      content: string | ((encoder: EscPosEncoder) => void)
    ): this;
    barcode(
      value: string,
      symbology: string,
      options?: { height?: number; width?: number; text?: boolean }
    ): this;
    qrcode(
      value: string,
      options?: { model?: 1 | 2; size?: number; errorlevel?: 'l' | 'm' | 'q' | 'h' }
    ): this;
    cut(type?: 'full' | 'partial'): this;
    pulse(device?: number, on?: number, off?: number): this;
    raw(bytes: number[]): this;
    encode(): Uint8Array;
  }
}
