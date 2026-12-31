"use client";

import dynamic from "next/dynamic";

export const BatonView = dynamic(() => import("./BatonStage").then(m => m.BatonStage), {
  ssr: false,
  loading: () => <p role="status" className="m-auto text-center font-bold">응원 무대를 준비하고 있어요…</p>,
});
