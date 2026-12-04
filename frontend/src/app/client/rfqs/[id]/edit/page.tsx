import { Suspense } from "react";
import { Spinner } from "@/components/ui";
import View from "./View";

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <View />
    </Suspense>
  );
}
