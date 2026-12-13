import "server-only";

import { getUnitDirectory } from "../../unidades/_lib/unit-directory-data";

export type InstrumentScope = { id: string; name: string; company: string; canEdit: boolean; canManage: boolean; reviewRole?: "reviewer" | "approver" };

export async function getInstrumentScopes(): Promise<InstrumentScope[] | undefined> {
  const directory = await getUnitDirectory();
  return directory?.units?.flatMap((unit) => {
    const managesOrganization = unit.workspace_organizations.created_by === directory.accountId;
    const membership = unit.workspace_unit_members.find((member) =>
      member.account_id === directory.accountId && member.accepted_at !== null,
    );
    return managesOrganization || membership ? [{
      id: unit.id,
      name: unit.name,
      company: unit.workspace_organizations.name,
      reviewRole: membership?.role === "reviewer" || membership?.role === "approver" ? membership.role : undefined,
      canManage: managesOrganization || membership?.role === "admin",
      canEdit: managesOrganization || membership?.role === "admin" || membership?.role === "technician",
    }] : [];
  });
}
