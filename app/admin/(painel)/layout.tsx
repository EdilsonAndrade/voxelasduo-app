import { auth } from "@/lib/auth/config";
import MenuAdmin from "@/components/admin/MenuAdmin";
import styles from "@/components/admin/admin.module.css";

export default async function AdminPainelLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  return (
    <>
      <div className={styles.topoAdmin}>
        <div className={`container ${styles.topoAdminConteudo}`}>
          <MenuAdmin nomeUsuario={session?.user?.name} />
        </div>
      </div>
      {children}
    </>
  );
}
