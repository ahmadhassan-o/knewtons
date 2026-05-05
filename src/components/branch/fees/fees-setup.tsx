// Setup tab — three sections stacked vertically. Categories, then per-class
// fee structure, then institution-wide concessions.
"use client";
import * as React from "react";
import { CategoriesSection } from "./categories-section";
import { StructureSection } from "./structure-section";
import { ConcessionsSection } from "./concessions-section";

export function FeesSetup({
  branchId,
  canManage,
}: {
  branchId: string;
  canManage: boolean;
}) {
  const categoriesRef = React.useRef<HTMLDivElement | null>(null);

  return (
    <div className="grid gap-6">
      <div ref={categoriesRef}>
        <CategoriesSection branchId={branchId} canManage={canManage} />
      </div>
      <StructureSection
        branchId={branchId}
        canManage={canManage}
        onScrollToCategories={() =>
          categoriesRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          })
        }
      />
      <ConcessionsSection branchId={branchId} canManage={canManage} />
    </div>
  );
}
