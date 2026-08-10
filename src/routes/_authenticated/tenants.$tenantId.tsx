import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  Plus,
  FileText,
  Download,
  Trash2,
  Loader2,
  DoorClosed,
  StopCircle,
  Upload,
} from "lucide-react";
import { TenantCrmSection } from "@/components/TenantCrm";

export const Route = createFileRoute("/_authenticated/tenants/$tenantId")({
  ssr: false,
  beforeLoad: async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) throw redirect({ to: "/auth" });
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id);
    if (!roles?.some((r) => r.role === "admin")) {
      throw redirect({ to: "/dashboard" });
    }
  },
  head: () => ({ meta: [{ title: "Tenant — Rent & Loan Manager" }] }),
  component: TenantDetail,
});

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);

const DOC_CATEGORIES = [
  { value: "id_proof", label: "ID Proof" },
  { value: "address_proof", label: "Address Proof" },
  { value: "agreement", label: "Agreement" },
  { value: "other", label: "Other" },
];

function TenantDetail() {
  const { tenantId } = Route.useParams();
  const qc = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [endLeaseId, setEndLeaseId] = useState<string | null>(null);
  const [deleteDocId, setDeleteDocId] = useState<string | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["tenant", tenantId, "profile"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", tenantId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: leases } = useQuery({
    queryKey: ["tenant", tenantId, "leases"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leases")
        .select("*, rooms(room_number, floor, type)")
        .eq("tenant_id", tenantId)
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: documents } = useQuery({
    queryKey: ["tenant", tenantId, "documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const activeLease = leases?.find((l) => l.status === "active");

  const endLease = useMutation({
    mutationFn: async (leaseId: string) => {
      const lease = leases?.find((l) => l.id === leaseId);
      if (!lease) throw new Error("Lease not found");
      const today = new Date().toISOString().slice(0, 10);
      const { error: e1 } = await supabase
        .from("leases")
        .update({ status: "ended", end_date: today })
        .eq("id", leaseId);
      if (e1) throw e1;
      const { error: e2 } = await supabase
        .from("rooms")
        .update({ status: "vacant" })
        .eq("id", lease.room_id);
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Lease ended, room marked vacant");
      qc.invalidateQueries({ queryKey: ["tenant", tenantId] });
      qc.invalidateQueries({ queryKey: ["rooms"] });
      qc.invalidateQueries({ queryKey: ["admin", "stats"] });
      qc.invalidateQueries({ queryKey: ["tenants-list"] });
      setEndLeaseId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteDoc = useMutation({
    mutationFn: async (docId: string) => {
      const doc = documents?.find((d) => d.id === docId);
      if (!doc) throw new Error("Document not found");
      const { error: sErr } = await supabase.storage
        .from("tenant-documents")
        .remove([doc.storage_path]);
      if (sErr) throw sErr;
      const { error } = await supabase.from("documents").delete().eq("id", docId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Document deleted");
      qc.invalidateQueries({ queryKey: ["tenant", tenantId, "documents"] });
      setDeleteDocId(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function handleDownload(path: string, title: string) {
    const { data, error } = await supabase.storage
      .from("tenant-documents")
      .createSignedUrl(path, 60);
    if (error || !data?.signedUrl) {
      toast.error(error?.message || "Could not create link");
      return;
    }
    const a = document.createElement("a");
    a.href = data.signedUrl;
    a.download = title;
    a.target = "_blank";
    a.rel = "noopener";
    a.click();
  }

  if (!profile) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link to="/tenants">
            <ArrowLeft className="mr-1 h-4 w-4" /> Back to tenants
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            {profile.full_name || "Unnamed tenant"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{profile.email}</p>
        </div>
        {!activeLease && (
          <Button onClick={() => setAssignOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Assign Room
          </Button>
        )}
      </div>

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <InfoRow icon={<Mail className="h-4 w-4" />} label="Email" value={profile.email} />
          <InfoRow icon={<Phone className="h-4 w-4" />} label="Phone" value={profile.phone} />
          <InfoRow icon={<MapPin className="h-4 w-4" />} label="Address" value={profile.address} />
          <InfoRow
            icon={<Briefcase className="h-4 w-4" />}
            label="Occupation"
            value={profile.occupation}
          />
        </CardContent>
      </Card>

      {/* Tenant CRM */}
      <TenantCrmSection tenantId={tenantId} />



      {/* Active lease */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Current lease</CardTitle>
          <CardDescription>Active room assignment.</CardDescription>
        </CardHeader>
        <CardContent>
          {activeLease ? (
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <DoorClosed className="h-4 w-4 text-primary" />
                  <span className="text-lg font-semibold">
                    Room {(activeLease.rooms as { room_number: string } | null)?.room_number}
                  </span>
                  <Badge variant="outline" className="border-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 capitalize">
                    {activeLease.status}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Since {activeLease.start_date} • Rent {inr(activeLease.monthly_rent)}/mo • Deposit {inr(activeLease.security_deposit)}
                </p>
              </div>
              <Button variant="outline" onClick={() => setEndLeaseId(activeLease.id)}>
                <StopCircle className="mr-2 h-4 w-4" />
                End lease
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No active lease. Click "Assign Room" to link this tenant to a room.
            </p>
          )}

          {leases && leases.filter((l) => l.status !== "active").length > 0 && (
            <div className="mt-6">
              <h4 className="mb-2 text-sm font-medium text-muted-foreground">Past leases</h4>
              <ul className="space-y-2">
                {leases
                  .filter((l) => l.status !== "active")
                  .map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                    >
                      <span>
                        Room {(l.rooms as { room_number: string } | null)?.room_number} · {l.start_date} → {l.end_date || "—"}
                      </span>
                      <Badge variant="outline" className="capitalize">
                        {l.status}
                      </Badge>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Documents */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg">Documents</CardTitle>
            <CardDescription>Private files stored securely.</CardDescription>
          </div>
          <Button onClick={() => setUploadOpen(true)} size="sm">
            <Upload className="mr-2 h-4 w-4" />
            Upload
          </Button>
        </CardHeader>
        <CardContent>
          {documents && documents.length > 0 ? (
            <ul className="space-y-2">
              {documents.map((d) => (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="rounded-md bg-secondary p-2 text-secondary-foreground">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {DOC_CATEGORIES.find((c) => c.value === d.category)?.label ?? d.category}
                        {d.size_bytes ? ` · ${(d.size_bytes / 1024).toFixed(1)} KB` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownload(d.storage_path, d.title)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteDocId(d.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No documents uploaded yet.
            </p>
          )}
        </CardContent>
      </Card>

      <AssignLeaseDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        tenantId={tenantId}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["tenant", tenantId] });
          qc.invalidateQueries({ queryKey: ["rooms"] });
          qc.invalidateQueries({ queryKey: ["admin", "stats"] });
          qc.invalidateQueries({ queryKey: ["tenants-list"] });
        }}
      />

      <UploadDocDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        tenantId={tenantId}
        onSaved={() => qc.invalidateQueries({ queryKey: ["tenant", tenantId, "documents"] })}
      />

      <AlertDialog open={!!endLeaseId} onOpenChange={(o) => !o && setEndLeaseId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End this lease?</AlertDialogTitle>
            <AlertDialogDescription>
              The lease will be marked as ended (today's date) and the room will become vacant.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => endLeaseId && endLease.mutate(endLeaseId)}>
              {endLease.isPending ? "Ending…" : "End lease"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteDocId} onOpenChange={(o) => !o && setDeleteDocId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this document?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the file. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteDocId && deleteDoc.mutate(deleteDocId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteDoc.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-border/60 p-3">
      <div className="mt-0.5 rounded-md bg-secondary p-1.5 text-secondary-foreground">{icon}</div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value || <span className="text-muted-foreground">—</span>}</p>
      </div>
    </div>
  );
}

function AssignLeaseDialog({
  open,
  onOpenChange,
  tenantId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tenantId: string;
  onSaved: () => void;
}) {
  const [roomId, setRoomId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [notes, setNotes] = useState("");

  const { data: vacantRooms } = useQuery({
    queryKey: ["rooms", "vacant"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rooms")
        .select("id, room_number, monthly_rent, security_deposit, floor, type")
        .eq("status", "vacant")
        .order("room_number");
      if (error) throw error;
      return data;
    },
    enabled: open,
  });

  const assign = useMutation({
    mutationFn: async () => {
      if (!roomId) throw new Error("Select a room");
      const room = vacantRooms?.find((r) => r.id === roomId);
      const payload = {
        tenant_id: tenantId,
        room_id: roomId,
        start_date: startDate,
        monthly_rent: Number(rent || room?.monthly_rent || 0),
        security_deposit: Number(deposit || room?.security_deposit || 0),
        status: "active",
        notes: notes.trim() || null,
      };
      const { error: lErr } = await supabase.from("leases").insert(payload);
      if (lErr) throw lErr;
      const { error: rErr } = await supabase
        .from("rooms")
        .update({ status: "occupied" })
        .eq("id", roomId);
      if (rErr) throw rErr;
    },
    onSuccess: () => {
      toast.success("Room assigned");
      onSaved();
      onOpenChange(false);
      setRoomId("");
      setRent("");
      setDeposit("");
      setNotes("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const selected = vacantRooms?.find((r) => r.id === roomId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Room</DialogTitle>
          <DialogDescription>Link this tenant to a vacant room.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assign.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label>Vacant room *</Label>
            <Select
              value={roomId}
              onValueChange={(v) => {
                setRoomId(v);
                const r = vacantRooms?.find((x) => x.id === v);
                if (r) {
                  setRent(String(r.monthly_rent));
                  setDeposit(String(r.security_deposit));
                }
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a vacant room" />
              </SelectTrigger>
              <SelectContent>
                {vacantRooms && vacantRooms.length > 0 ? (
                  vacantRooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      Room {r.room_number} · {r.type.toUpperCase()} · {inr(Number(r.monthly_rent))}
                    </SelectItem>
                  ))
                ) : (
                  <div className="px-3 py-2 text-sm text-muted-foreground">No vacant rooms</div>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="start">Start date *</Label>
              <Input
                id="start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rent">Monthly rent (₹) *</Label>
              <Input
                id="rent"
                type="number"
                min="0"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
                placeholder={selected ? String(selected.monthly_rent) : ""}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deposit">Security deposit (₹)</Label>
            <Input
              id="deposit"
              type="number"
              min="0"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={assign.isPending || !roomId}>
              {assign.isPending ? "Assigning…" : "Assign"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UploadDocDialog({
  open,
  onOpenChange,
  tenantId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tenantId: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("other");
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a file");
      if (!title.trim()) throw new Error("Title is required");
      if (file.size > 10 * 1024 * 1024) throw new Error("File too large (max 10 MB)");

      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${tenantId}/${Date.now()}_${safe}`;
      const { error: sErr } = await supabase.storage
        .from("tenant-documents")
        .upload(path, file, { contentType: file.type });
      if (sErr) throw sErr;

      const { data: userData } = await supabase.auth.getUser();
      const { error: dErr } = await supabase.from("documents").insert({
        tenant_id: tenantId,
        uploaded_by: userData.user?.id ?? null,
        title: title.trim(),
        category,
        storage_path: path,
        mime_type: file.type,
        size_bytes: file.size,
        notes: notes.trim() || null,
      });
      if (dErr) {
        await supabase.storage.from("tenant-documents").remove([path]);
        throw dErr;
      }
    },
    onSuccess: () => {
      toast.success("Document uploaded");
      onSaved();
      onOpenChange(false);
      setTitle("");
      setCategory("other");
      setFile(null);
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload document</DialogTitle>
          <DialogDescription>Files up to 10 MB. Stored privately.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            upload.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Aadhaar Card"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOC_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="file">File *</Label>
            <Input
              id="file"
              ref={fileRef}
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              accept="image/*,application/pdf"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-notes">Notes</Label>
            <Textarea
              id="doc-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={upload.isPending}>
              {upload.isPending ? "Uploading…" : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
