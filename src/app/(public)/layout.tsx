import HorizontalLogo from "@/assets/img/hlogodark.png";
import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./access.module.css";

export const metadata: Metadata = { title: "Selecionar empresa" };

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.brand}>
          <div className={styles.wordmark}>
            <Image src={HorizontalLogo} alt="" width={38} priority />
            <span>in.pulse</span>
          </div>
          <div aria-hidden="true" className={styles.art}>
            <Image src={HorizontalLogo} alt="" sizes="360px" priority />
          </div>
        </div>
        <section className={styles.panel}>{children}</section>
      </div>
    </main>
  );
}
