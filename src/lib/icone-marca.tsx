// Desenho do ícone do app: o logotipo do escritório ou, sem ele, as iniciais na cor da marca.
import { ImageResponse } from "next/og";
import { MARCA, iniciais } from "./marca";
import { logoComoDataUrl } from "./marca-logo";

export async function iconeDaMarca(lado: number): Promise<ImageResponse> {
  const logo = await logoComoDataUrl();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0b1220",
        }}
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} width={lado} height={lado} style={{ objectFit: "cover" }} alt="" />
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: lado * 0.78,
              height: lado * 0.78,
              borderRadius: lado * 0.18,
              background: MARCA.cor,
              color: MARCA.texto,
              fontSize: lado * 0.36,
              fontWeight: 700,
              letterSpacing: lado * -0.01,
            }}
          >
            {iniciais(MARCA.nome)}
          </div>
        )}
      </div>
    ),
    { width: lado, height: lado },
  );
}
