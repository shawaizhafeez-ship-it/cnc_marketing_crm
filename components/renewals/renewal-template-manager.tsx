"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createRenewalTemplate,
  deleteRenewalTemplate,
  type RenewalTemplateActionState,
} from "@/app/(dashboard)/renewals/actions";
import {
  DEFAULT_RENEWAL_TEMPLATE_HTML,
  RENEWAL_TEMPLATE_VARIABLES,
  type RenewalTemplate,
} from "@/lib/renewals/template-types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type RenewalTemplateManagerProps = {
  templates: RenewalTemplate[];
};

const initialState: RenewalTemplateActionState = {};

export function RenewalTemplateManager({
  templates,
}: RenewalTemplateManagerProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createRenewalTemplate,
    initialState
  );
  const [open, setOpen] = useState(false);
  const [deletePending, startDelete] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (state.success) {
      toast.success(state.success);
      setOpen(false);
      router.refresh();
    }
    if (state.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  function handleDelete(id: string) {
    setDeletingId(id);
    startDelete(async () => {
      const result = await deleteRenewalTemplate(id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(result.success ?? "Template deleted.");
        router.refresh();
      }
      setDeletingId(null);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Renewal email templates
          </CardTitle>
          <CardDescription>
            Create your own HTML template for yearly / expired campaigns, then pick
            it in the send panel below.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant={open ? "outline" : "default"}
          size="sm"
          onClick={() => setOpen((v) => !v)}
        >
          <Plus className="h-4 w-4" />
          {open ? "Close" : "New template"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {open && (
          <form action={formAction} className="space-y-4 rounded-lg border p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tpl-name">Template name</Label>
                <Input
                  id="tpl-name"
                  name="name"
                  required
                  placeholder="Expired certificates 2024–2025"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tpl-subject">Email subject</Label>
                <Input
                  id="tpl-subject"
                  name="subject"
                  required
                  defaultValue="Your expired CE certificate(s) — {company_name}"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tpl-description">Description (optional)</Label>
              <Input
                id="tpl-description"
                name="description"
                placeholder="Internal note about when to use this template"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tpl-html">HTML content</Label>
              <Textarea
                id="tpl-html"
                name="html_content"
                required
                rows={12}
                defaultValue={DEFAULT_RENEWAL_TEMPLATE_HTML}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Variables:{" "}
                {RENEWAL_TEMPLATE_VARIABLES.map((variable) => (
                  <code
                    key={variable}
                    className="mr-1 rounded bg-muted px-1 py-0.5"
                  >
                    {`{${variable}}`}
                  </code>
                ))}
                — wrap <code className="rounded bg-muted px-1">{`{certificate_list}`}</code>{" "}
                in <code className="rounded bg-muted px-1">&lt;ol&gt;</code> yourself.
              </p>
            </div>

            <div className="flex gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? (
                  <>
                    <Loader2 className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save template"
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No custom templates yet. Click <strong>New template</strong> to create
            one. The built-in expired template is always available when sending.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {templates.map((template) => (
              <li
                key={template.id}
                className="flex items-start justify-between gap-4 p-4"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">{template.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    Subject: {template.subject}
                  </p>
                  {template.description && (
                    <p className="text-xs text-muted-foreground">
                      {template.description}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  disabled={deletePending && deletingId === template.id}
                  onClick={() => handleDelete(template.id)}
                >
                  {deletePending && deletingId === template.id ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
