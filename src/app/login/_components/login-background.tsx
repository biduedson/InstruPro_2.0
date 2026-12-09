import Image from "next/image";

type Props = {
  hasDesktopImage: boolean;
  hasMobileImage: boolean;
};

/**
 * Fundo da tela de login. Usa a imagem desktop por padrão e a versão mobile
 * em telas pequenas; os arquivos vivem em `public/login`.
 */
export function LoginBackground({ hasDesktopImage, hasMobileImage }: Props) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#1a2a42]"
    >
      {hasDesktopImage ? (
        <Image
          src="/login/desktop.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className={`object-cover ${hasMobileImage ? "hidden object-center md:block" : "object-left-bottom md:object-center"}`}
        />
      ) : null}
      {hasMobileImage ? (
        <Image
          src="/login/mobile.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center md:hidden"
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0d1626]/75 via-[#0d1626]/35 to-[#0d1626]/75" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_transparent_35%,_rgba(8,14,24,0.55)_100%)]" />
    </div>
  );
}
