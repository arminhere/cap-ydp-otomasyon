import { requireUserWithRole } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default async function ChangePasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUserWithRole(["COORDINATOR", "STUDENT", "DEPARTMENT_HEAD"]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>
      <Footer />
    </div>
  );
}
