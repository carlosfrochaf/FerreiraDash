// Áudio (ogg/opus do WhatsApp, m4a, wav) vira MP3 no navegador antes do envio.
import { paraPdf } from "./pdf-imagem";

const TAXA = 24000; // voz: sobra qualidade e o arquivo fica leve
const KBPS = 48; // ~29 minutos em 10 MB
const BLOCO = 1152;
const EXT = /\.(ogg|oga|opus|mp3|m4a|aac|wav)$/i;

export function ehAudio(f: { type: string; name: string }): boolean {
  return f.type.startsWith("audio/") || EXT.test(f.name);
}

export function ehMp3(f: { type: string; name: string }): boolean {
  return f.type === "audio/mpeg" || f.type === "audio/mp3" || /\.mp3$/i.test(f.name);
}

export function nomeMp3(nome: string): string {
  return `${nome.replace(/\.[^./\\]+$/, "")}.mp3`;
}

/** Amostras de -1 a 1 para 16 bits, sem estourar. */
export function para16Bits(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = Math.max(-1, Math.min(1, f[i]));
    out[i] = v < 0 ? v * 32768 : v * 32767;
  }
  return out;
}

/** Codifica em MP3 mono, com pausas para não travar a tela. */
export async function codificarMp3(amostras: Int16Array, taxa = TAXA): Promise<Uint8Array<ArrayBuffer>[]> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const enc = new Mp3Encoder(1, taxa, KBPS);
  const partes: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0, n = 0; i < amostras.length; i += BLOCO, n++) {
    const p = enc.encodeBuffer(amostras.subarray(i, i + BLOCO));
    if (p.length) partes.push(new Uint8Array(p));
    if (n % 400 === 399) await new Promise((r) => setTimeout(r));
  }
  const fim = enc.flush();
  if (fim.length) partes.push(new Uint8Array(fim));
  return partes;
}

export async function paraMp3(arquivo: File): Promise<File> {
  if (ehMp3(arquivo)) return new File([arquivo], nomeMp3(arquivo.name), { type: "audio/mpeg" });
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(await arquivo.arrayBuffer());
  } catch {
    throw new Error(`${arquivo.name}: este navegador não conseguiu ler o áudio.`);
  }
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const canal = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += canal[i] / audio.numberOfChannels;
  }
  return new File(await codificarMp3(para16Bits(mono)), nomeMp3(arquivo.name), { type: "audio/mpeg" });
}

/** Deixa tudo pronto para enviar: foto vira PDF e áudio vira MP3 (áudio nunca é juntado ao PDF). */
export async function prepararArquivos(arquivos: File[], juntar: boolean): Promise<File[]> {
  const resto = arquivos.filter((a) => !ehAudio(a));
  const saida = resto.length ? await paraPdf(resto, juntar) : [];
  for (const a of arquivos) if (ehAudio(a)) saida.push(await paraMp3(a));
  return saida;
}
