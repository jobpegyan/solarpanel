import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2, Plus, Pencil, Trash2, Users, ShieldCheck, ShieldAlert } from "lucide-react";
import {
  updateTenantCrm,
  addFamilyMember,
  updateFamilyMember,
  deleteFamilyMember,
} from "@/lib/tenant-crm.functions";

type Kyc = "pending" | "verified" | "rejected";

interface FamilyMember {
  id: string;
  tenant_id: string;
  name: string;
  relation: string | null;
  age: number | null;
  phone: string | null;
  notes: string | null;
}

interface CrmProfile {
  id: string;
  occupation: string | null;
  company_name: string | null;
  office_address: string | null;
  nominee_name: string | null;
  nominee_relation: string | null;
  nominee_phone: string | null;
  reference_person_name: string | null;
  reference_person_phone: string | null;
  reference_person_relation: string | null;
  blacklisted: boolean;
  blacklist_notes: string | null;
  previous_rental_history: string | null;
  kyc_status: Kyc;
}

const kycTone: Record<Kyc, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  verified: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  rejected: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400",
};

export function TenantCrmBadges({
  kyc,
  blacklisted,
}: {
  kyc: Kyc | null | undefined;
  blacklisted: boolean | null | undefined;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant="outline" className={`border-0 capitalize ${kycTone[(kyc ?? "pending") as Kyc]}`}>
        <ShieldCheck className="mr-1 h-3 w-3" /> KYC: {kyc ?? "pending"}
      </Badge>
      {blacklisted && (
        <Badge variant="outline" className="border-0 bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400">
          <ShieldAlert className="mr-1 h-3 w-3" /> Blacklisted
        </Badge>
      )}
    </div>
  );
}

export function TenantCrmSection({
  tenantId,
  readOnly = false,
}: {
  tenantId: string;
  readOnly?: boolean;
}) {
  const qc = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["tenant", tenantId, "crm-profile"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, occupation, company_name, office_address, nominee_name, nominee_relation, nominee_phone, reference_person_name, reference_person_phone, reference_person_relation, blacklisted, blacklist_notes, previous_rental_history, kyc_status",
        )
        .eq("id", tenantId)
        .maybeSingle();
      if (error) throw error;
      return data as CrmProfile | null;
    },
  });

  const { data: family } = useQuery({
    queryKey: ["tenant", tenantId, "family"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_family_members")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as FamilyMember[];
    },
  });

  if (isLoading || !profile) {
    return (
      <Card>
        <CardContent className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <CrmProfileCard profile={profile} readOnly={readOnly} onSaved={() => qc.invalidateQueries({ queryKey: ["tenant", tenantId, "crm-profile"] })} />
      <FamilyCard
        tenantId={tenantId}
        members={family ?? []}
        readOnly={readOnly}
        onChanged={() => qc.invalidateQueries({ queryKey: ["tenant", tenantId, "family"] })}
      />
    </div>
  );
}

function CrmProfileCard({
  profile,
  readOnly,
  onSaved,
}: {
  profile: CrmProfile;
  readOnly: boolean;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm(profile), [profile]);

  const dirty = JSON.stringify(form) !== JSON.stringify(profile);

  async function save() {
    setSaving(true);
    const res = await updateTenantCrm({
      data: {
        id: profile.id,
        occupation: form.occupation ?? "",
        company_name: form.company_name ?? "",
        office_address: form.office_address ?? "",
        nominee_name: form.nominee_name ?? "",
        nominee_relation: form.nominee_relation ?? "",
        nominee_phone: form.nominee_phone ?? "",
        reference_person_name: form.reference_person_name ?? "",
        reference_person_phone: form.reference_person_phone ?? "",
        reference_person_relation: form.reference_person_relation ?? "",
        blacklisted: form.blacklisted,
        blacklist_notes: form.blacklist_notes ?? "",
        previous_rental_history: form.previous_rental_history ?? "",
        kyc_status: form.kyc_status,
      },
    });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("CRM updated");
    onSaved();
  }

  const set = <K extends keyof CrmProfile>(k: K, v: CrmProfile[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Tenant CRM</CardTitle>
            <CardDescription>KYC, occupation, nominee, references and blacklist notes.</CardDescription>
          </div>
          <TenantCrmBadges kyc={form.kyc_status} blacklisted={form.blacklisted} />
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* KYC */}
        <Section title="Verification">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="KYC status">
              {readOnly ? (
                <ReadOnly value={form.kyc_status} />
              ) : (
                <Select value={form.kyc_status} onValueChange={(v) => set("kyc_status", v as Kyc)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="verified">Verified</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Blacklisted">
              {readOnly ? (
                <ReadOnly value={form.blacklisted ? "Yes" : "No"} />
              ) : (
                <div className="flex h-10 items-center gap-2">
                  <Switch checked={form.blacklisted} onCheckedChange={(v) => set("blacklisted", v)} />
                  <span className="text-sm text-muted-foreground">
                    {form.blacklisted ? "This tenant is blacklisted" : "Not blacklisted"}
                  </span>
                </div>
              )}
            </Field>
          </div>
          {(form.blacklisted || form.blacklist_notes) && (
            <Field label="Blacklist notes">
              {readOnly ? (
                <ReadOnly value={form.blacklist_notes} multiline />
              ) : (
                <Textarea
                  rows={2}
                  value={form.blacklist_notes ?? ""}
                  onChange={(e) => set("blacklist_notes", e.target.value)}
                  placeholder="Reason, incident details, dates…"
                />
              )}
            </Field>
          )}
        </Section>

        {/* Occupation */}
        <Section title="Occupation">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Occupation">
              {readOnly ? <ReadOnly value={form.occupation} /> : (
                <Input value={form.occupation ?? ""} onChange={(e) => set("occupation", e.target.value)} />
              )}
            </Field>
            <Field label="Company name">
              {readOnly ? <ReadOnly value={form.company_name} /> : (
                <Input value={form.company_name ?? ""} onChange={(e) => set("company_name", e.target.value)} />
              )}
            </Field>
          </div>
          <Field label="Office address">
            {readOnly ? <ReadOnly value={form.office_address} multiline /> : (
              <Textarea rows={2} value={form.office_address ?? ""} onChange={(e) => set("office_address", e.target.value)} />
            )}
          </Field>
        </Section>

        {/* Nominee */}
        <Section title="Nominee">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name">
              {readOnly ? <ReadOnly value={form.nominee_name} /> : (
                <Input value={form.nominee_name ?? ""} onChange={(e) => set("nominee_name", e.target.value)} />
              )}
            </Field>
            <Field label="Relation">
              {readOnly ? <ReadOnly value={form.nominee_relation} /> : (
                <Input value={form.nominee_relation ?? ""} onChange={(e) => set("nominee_relation", e.target.value)} placeholder="Father / Spouse …" />
              )}
            </Field>
            <Field label="Phone">
              {readOnly ? <ReadOnly value={form.nominee_phone} /> : (
                <Input value={form.nominee_phone ?? ""} onChange={(e) => set("nominee_phone", e.target.value)} />
              )}
            </Field>
          </div>
        </Section>

        {/* Reference */}
        <Section title="Reference person">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name">
              {readOnly ? <ReadOnly value={form.reference_person_name} /> : (
                <Input value={form.reference_person_name ?? ""} onChange={(e) => set("reference_person_name", e.target.value)} />
              )}
            </Field>
            <Field label="Relation">
              {readOnly ? <ReadOnly value={form.reference_person_relation} /> : (
                <Input value={form.reference_person_relation ?? ""} onChange={(e) => set("reference_person_relation", e.target.value)} />
              )}
            </Field>
            <Field label="Phone">
              {readOnly ? <ReadOnly value={form.reference_person_phone} /> : (
                <Input value={form.reference_person_phone ?? ""} onChange={(e) => set("reference_person_phone", e.target.value)} />
              )}
            </Field>
          </div>
        </Section>

        {/* Previous rental history */}
        <Section title="Previous rental history">
          <Field label="Notes">
            {readOnly ? <ReadOnly value={form.previous_rental_history} multiline /> : (
              <Textarea
                rows={3}
                value={form.previous_rental_history ?? ""}
                onChange={(e) => set("previous_rental_history", e.target.value)}
                placeholder="Previous landlords, addresses, tenure, reason for leaving…"
              />
            )}
          </Field>
        </Section>

        {!readOnly && (
          <div className="flex justify-end">
            <Button onClick={save} disabled={saving || !dirty}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save CRM
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FamilyCard({
  tenantId,
  members,
  readOnly,
  onChanged,
}: {
  tenantId: string;
  members: FamilyMember[];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyMember | null>(null);
  const [deleting, setDeleting] = useState<FamilyMember | null>(null);

  const del = useMutation({
    mutationFn: async (id: string) => {
      const res = await deleteFamilyMember({ data: { id } });
      if (!res.ok) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Family member removed");
      setDeleting(null);
      onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-lg">Family members</CardTitle>
          <CardDescription>People living with or dependent on this tenant.</CardDescription>
        </div>
        {!readOnly && (
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Add member
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {members.length === 0 ? (
          <div className="py-8 text-center">
            <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No family members added yet.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {m.name}
                    {m.relation && (
                      <span className="ml-2 text-xs text-muted-foreground">· {m.relation}</span>
                    )}
                    {m.age != null && (
                      <span className="ml-2 text-xs text-muted-foreground">· {m.age}y</span>
                    )}
                  </p>
                  {m.phone && <p className="text-xs text-muted-foreground">{m.phone}</p>}
                  {m.notes && <p className="mt-1 text-xs text-muted-foreground">{m.notes}</p>}
                </div>
                {!readOnly && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(m)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleting(m)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <FamilyDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        tenantId={tenantId}
        onSaved={onChanged}
      />
      <FamilyDialog
        member={editing}
        onOpenChange={(o) => !o && setEditing(null)}
        onSaved={onChanged}
      />
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this family member?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove <span className="font-medium">{deleting?.name}</span> from this tenant's family list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleting) del.mutate(deleting.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {del.isPending ? "Removing…" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function FamilyDialog({
  open,
  onOpenChange,
  tenantId,
  member,
  onSaved,
}: {
  open?: boolean;
  onOpenChange: (o: boolean) => void;
  tenantId?: string;
  member?: FamilyMember | null;
  onSaved: () => void;
}) {
  const isEdit = !!member;
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (member) {
      setName(member.name);
      setRelation(member.relation ?? "");
      setAge(member.age?.toString() ?? "");
      setPhone(member.phone ?? "");
      setNotes(member.notes ?? "");
    } else {
      setName("");
      setRelation("");
      setAge("");
      setPhone("");
      setNotes("");
    }
  }, [member, open]);

  async function submit() {
    if (name.trim().length < 1) return toast.error("Name required");
    setSaving(true);
    const ageNum = age.trim() ? Number(age) : null;
    const res = isEdit
      ? await updateFamilyMember({
          data: { id: member!.id, name: name.trim(), relation, age: ageNum, phone, notes },
        })
      : await addFamilyMember({
          data: { tenant_id: tenantId!, name: name.trim(), relation, age: ageNum, phone, notes },
        });
    setSaving(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(isEdit ? "Member updated" : "Member added");
    onOpenChange(false);
    onSaved();
  }

  return (
    <Dialog open={isEdit ? !!member : !!open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit family member" : "Add family member"}</DialogTitle>
          <DialogDescription>
            {isEdit ? "Update the details below." : "Add a person living with or dependent on this tenant."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Name *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Relation</Label>
              <Input value={relation} onChange={(e) => setRelation(e.target.value)} placeholder="Spouse / Child …" />
            </div>
            <div className="space-y-1.5">
              <Label>Age</Label>
              <Input type="number" min="0" value={age} onChange={(e) => setAge(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium text-foreground">{title}</h4>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function ReadOnly({ value, multiline }: { value: string | null | undefined; multiline?: boolean }) {
  const v = value && value.length > 0 ? value : "—";
  return (
    <p className={`text-sm ${multiline ? "whitespace-pre-wrap" : ""} ${value ? "" : "text-muted-foreground"}`}>
      {v}
    </p>
  );
}
