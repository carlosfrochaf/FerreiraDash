import { iconeDaMarca } from "@/lib/icone-marca";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** Ícone do app (512 px): logotipo do escritório ou as iniciais. */
export default function Icon() {
  return iconeDaMarca(size.width);
}
