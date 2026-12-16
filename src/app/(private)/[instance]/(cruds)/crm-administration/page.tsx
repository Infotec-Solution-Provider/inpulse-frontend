import AdministrationPage from "@/lib/components/crm-administration";
import { Suspense } from "react";

export default function CrmAdministrationPage() {
  return (
    <Suspense fallback={null}>
      <AdministrationPage />
    </Suspense>
  );
}
