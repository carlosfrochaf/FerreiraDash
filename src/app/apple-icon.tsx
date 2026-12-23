import { iconeDaMarca } from "@/lib/icone-marca";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ícone do app (180 px, iPhone): logotipo do escritório ou as iniciais. */
export default function AppleIcon() {
  return iconeDaMarca(size.width);
}
