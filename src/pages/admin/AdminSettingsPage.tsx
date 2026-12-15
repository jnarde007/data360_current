import { useState, useEffect } from "react";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Mail,
  Send,
  Megaphone,
  Sliders,
} from "lucide-react";
import { APP_BUILD_TIME, APP_VERSION_LABEL } from "@/lib/app-version";
import { DiagnosticsApprovalCard } from "@/components/admin/DiagnosticsApprovalCard";

interface Settings {
  // General
  brand_name: string;
  affiliate_rate: string;
  support_whatsapp_url: string;
  whatsapp_channel_url: string;

  // Access Control
  require_email_verification: string;
  require_admin_approval: string;

  // Email Notifications
  notification_sender_email: string;
  notification_sender_name: string;
  send_email_on_approval: string;
  send_email_on_verification: string;

  // Service Notice Modal
  announcement_enabled: string;
  announcement_title: string;
  announcement_message: string;
  announcement_type: string;
}

const defaultSettings: Settings = {
  brand_name: "DATA360",
  affiliate_rate: "5",
  support_whatsapp_url: "",
  whatsapp_channel_url: "",

  require_email_verification: "false",
  require_admin_approval: "false",

  notification_sender_email: "",
  notification_sender_name: "DATA360",
  send_email_on_approval: "false",
  send_email_on_verification: "false",

  announcement_enabled: "true",
  announcement_title: "Delivery is instant across all networks",
  announcement_message: "We are open. All services are available:\n• MTN Data\n• Telecel Data\n• AirtelTigo Data\n• MTN AFA Registration",
  announcement_type: "active",
};

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);

  // Per-section saving states
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingGeneral, setSavingGeneral] = useState(false);

  // Password change states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("key, value");
      if (error) throw error;
      if (data) {
        const loaded: Record<string, string> = {};
        data.forEach((row: { key: string; value: string }) => {
          loaded[row.key] = row.value;
        });
        setSettings((prev) => ({ ...prev, ...loaded }));
      }
    } catch {
      toast({
        title: "Unable to load settings",
        description: "Please refresh the page and try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = (key: keyof Settings, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  // 1. Toggles & Switches: Auto-save immediately with rollback on error
  const toggleAndSave = async (key: keyof Settings, checked: boolean, label: string) => {
    const value = checked ? "true" : "false";
    const previous = settings[key];
    updateSetting(key, value);

    try {
      const { error } = await supabase
        .from("platform_settings")
        .upsert(
          { key, value, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );
      if (error) throw error;
      toast({
        title: `${label} updated`,
        description: checked ? `${label} is now enabled.` : `${label} is now disabled.`,
        variant: "success",
      });
    } catch {
      updateSetting(key, previous);
      toast({
        title: `Failed to update ${label}`,
        description: "The change could not be saved to the database. Please try again.",
        variant: "destructive",
      });
    }
  };

  // 2. Dedicated Save: Service Notice Modal
  const saveAnnouncement = async () => {
    setSavingAnnouncement(true);
    try {
      const timestamp = new Date().toISOString();
      const keysToSave = [
        { key: "announcement_enabled", value: settings.announcement_enabled },
        { key: "announcement_type", value: settings.announcement_type },
        { key: "announcement_title", value: settings.announcement_title.trim() },
        { key: "announcement_message", value: settings.announcement_message.trim() },
      ];

      for (const item of keysToSave) {
        const { error } = await supabase
          .from("platform_settings")
          .upsert({ key: item.key, value: item.value, updated_at: timestamp }, { onConflict: "key" });
        if (error) throw error;
      }

      toast({
        title: "Service Notice saved",
        description: "Modal content and style updated. Visitors will see the updated notice on next visit.",
        variant: "success",
      });
    } catch {
      toast({
        title: "Failed to save notice",
        description: "Could not update service notice settings. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingAnnouncement(false);
    }
  };

  // 3. Dedicated Save: Email Notifications
  const saveEmailSettings = async () => {
    setSavingEmail(true);
    try {
      const timestamp = new Date().toISOString();
      const keysToSave = [
        { key: "notification_sender_email", value: settings.notification_sender_email.trim() },
        { key: "notification_sender_name", value: settings.notification_sender_name.trim() },
      ];

      for (const item of keysToSave) {
        const { error } = await supabase
          .from("platform_settings")
          .upsert({ key: item.key, value: item.value, updated_at: timestamp }, { onConflict: "key" });
        if (error) throw error;
      }

      toast({
        title: "Email settings saved",
        description: "Sender configuration updated successfully.",
        variant: "success",
      });
    } catch {
      toast({
        title: "Failed to save email settings",
        description: "Could not update sender details. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  // 4. Dedicated Save: General Platform Settings
  const saveGeneralSettings = async () => {
    setSavingGeneral(true);
    try {
      const timestamp = new Date().toISOString();
      const keysToSave = [
        { key: "brand_name", value: settings.brand_name.trim() },
        { key: "affiliate_rate", value: settings.affiliate_rate.trim() },
        { key: "support_whatsapp_url", value: settings.support_whatsapp_url.trim() },
        { key: "whatsapp_channel_url", value: settings.whatsapp_channel_url.trim() },
      ];

      for (const item of keysToSave) {
        const { error } = await supabase
          .from("platform_settings")
          .upsert({ key: item.key, value: item.value, updated_at: timestamp }, { onConflict: "key" });
        if (error) throw error;
      }

      toast({
        title: "General settings saved",
        description: "Brand and support settings updated successfully.",
        variant: "success",
      });
    } catch {
      toast({
        title: "Failed to save general settings",
        description: "An error occurred while saving. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingGeneral(false);
    }
  };

  // 5. Change Password
  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast({
        title: "All fields required",
        description: "Please fill in your current password, new password, and confirmation.",
        variant: "destructive",
      });
      return;
    }
    if (newPassword.length < 6) {
      toast({
        title: "Password too short",
        description: "Your new password must be at least 6 characters long.",
        variant: "destructive",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        title: "Passwords do not match",
        description: "Please ensure your new password and confirmation are identical.",
        variant: "destructive",
      });
      return;
    }
    setChangingPassword(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) throw new Error("Not authenticated");
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (signInError) {
        toast({
          title: "Incorrect current password",
          description: "The current password you entered is wrong. Please try again.",
          variant: "destructive",
        });
        setChangingPassword(false);
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password changed successfully",
        description: "Your password has been updated.",
        variant: "success",
      });
    } catch (err: any) {
      toast({
        title: "Password change failed",
        description: err?.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setChangingPassword(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </AdminLayout>
    );
  }

  const titleLength = settings.announcement_title.length;

  return (
    <AdminLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Platform Settings</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Configure system options, customer access, notifications, and customer notices. Settings save independently per section.
          </p>
        </div>

        {/* 1. Customer Access Control (Auto-Saved Switches) */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Customer Access Control</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Control how new customers gain access to the platform. Toggles auto-save immediately.
          </p>

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Require Email Verification</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    When enabled, new customers must verify their email before accessing the platform.
                  </p>
                </div>
              </div>
              <Switch
                checked={settings.require_email_verification === "true"}
                onCheckedChange={(checked) =>
                  toggleAndSave("require_email_verification", checked, "Email Verification requirement")
                }
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Require Admin Approval</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    When enabled, new customer accounts must be approved by an admin before they can access the platform.
                  </p>
                </div>
              </div>
              <Switch
                checked={settings.require_admin_approval === "true"}
                onCheckedChange={(checked) =>
                  toggleAndSave("require_admin_approval", checked, "Admin Approval requirement")
                }
              />
            </div>
          </div>

          <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              Current mode:{" "}
              <span className="text-foreground">
                {settings.require_email_verification !== "true" &&
                  settings.require_admin_approval !== "true" &&
                  "Open access — customers can sign up and use the platform immediately."}
                {settings.require_email_verification === "true" &&
                  settings.require_admin_approval !== "true" &&
                  "Email verification required before access."}
                {settings.require_email_verification !== "true" &&
                  settings.require_admin_approval === "true" &&
                  "Admin approval required before access."}
                {settings.require_email_verification === "true" &&
                  settings.require_admin_approval === "true" &&
                  "Email verification + admin approval required before access."}
              </span>
            </p>
          </div>
        </div>

        {/* 2. Service Notice Modal (Dedicated Save Button) */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-display font-semibold text-foreground">Service Notice Modal</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Active</span>
              <Switch
                checked={settings.announcement_enabled === "true"}
                onCheckedChange={(checked) =>
                  toggleAndSave("announcement_enabled", checked, "Service Notice active status")
                }
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Display a clean modal notice to visitors and PWA users on initial visit or when service status changes.
          </p>

          <div className="space-y-4">
            <div>
              <Label>Notice Style</Label>
              <Select
                value={settings.announcement_type}
                onValueChange={(val) => updateSetting("announcement_type", val)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active / Open (Green — Service Active)</SelectItem>
                  <SelectItem value="info">Info (Blue — Announcement)</SelectItem>
                  <SelectItem value="warning">Warning (Amber — Advisory)</SelectItem>
                  <SelectItem value="urgent">Urgent (Red — Maintenance)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Sets the badge color, icon, and button theme shown on the notice modal.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label>Announcement Title</Label>
                <span
                  className={`text-[11px] ${
                    titleLength >= 60
                      ? "text-destructive font-semibold"
                      : "text-muted-foreground"
                  }`}
                >
                  {titleLength} / 60
                </span>
              </div>
              <Input
                value={settings.announcement_title}
                onChange={(e) =>
                  updateSetting("announcement_title", e.target.value.slice(0, 60))
                }
                placeholder="e.g. Delivery is instant across all networks"
                maxLength={60}
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Keep the heading clear and concise (maximum 60 characters).
              </p>
            </div>

            <div>
              <Label>Announcement Message</Label>
              <Textarea
                value={settings.announcement_message}
                onChange={(e) => updateSetting("announcement_message", e.target.value)}
                placeholder="We are open. All services are available:&#10;• MTN Data&#10;• Telecel Data&#10;• AirtelTigo Data"
                className="mt-1 min-h-[120px] font-sans text-sm"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Supports bullet points (•) and line breaks. Each bullet will render on a clean, separate line in the modal.
              </p>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              onClick={saveAnnouncement}
              disabled={savingAnnouncement}
              className="gradient-primary text-primary-foreground border-0 gap-2"
            >
              {savingAnnouncement && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Notice
            </Button>
          </div>
        </div>

        {/* 3. Email Notifications (Dedicated Save for text fields, Auto-save for switches) */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Email Notifications</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure email notifications sent to customers when their account is approved or email is verified.
          </p>

          <div className="space-y-4">
            <div>
              <Label>Sender Email Address</Label>
              <Input
                value={settings.notification_sender_email}
                onChange={(e) => updateSetting("notification_sender_email", e.target.value)}
                placeholder="e.g. notify@yourdomain.com"
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                The email address notifications will be sent from. Requires a verified custom email domain.
              </p>
            </div>
            <div>
              <Label>Sender Display Name</Label>
              <Input
                value={settings.notification_sender_name}
                onChange={(e) => updateSetting("notification_sender_name", e.target.value)}
                placeholder="e.g. DATA360"
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                The name shown in the "From" field of notification emails.
              </p>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <Button
              onClick={saveEmailSettings}
              disabled={savingEmail}
              variant="outline"
              className="gap-2"
            >
              {savingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Sender Settings
            </Button>
          </div>

          <div className="space-y-3 pt-2 border-t border-border/60">
            <p className="text-sm font-semibold text-foreground">Notification Triggers (Auto-Saved)</p>
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Account Approved</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Send an email when an admin approves a customer account.
                  </p>
                </div>
              </div>
              <Switch
                checked={settings.send_email_on_approval === "true"}
                onCheckedChange={(checked) =>
                  toggleAndSave("send_email_on_approval", checked, "Account Approved email trigger")
                }
              />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Email Verified</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Send a confirmation email when a customer's email is successfully verified.
                  </p>
                </div>
              </div>
              <Switch
                checked={settings.send_email_on_verification === "true"}
                onCheckedChange={(checked) =>
                  toggleAndSave("send_email_on_verification", checked, "Email Verified email trigger")
                }
              />
            </div>
          </div>
        </div>

        {/* 4. General Settings (Dedicated Save Button) */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">General Platform Settings</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Brand configuration, affiliate commission rate, and public support channels.
          </p>

          <div className="space-y-4">
            <div>
              <Label>Brand Name</Label>
              <Input
                value={settings.brand_name}
                onChange={(e) => updateSetting("brand_name", e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Affiliate Commission Rate (%)</Label>
              <Input
                type="number"
                value={settings.affiliate_rate}
                onChange={(e) => updateSetting("affiliate_rate", e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>WhatsApp Support URL</Label>
              <Input
                value={settings.support_whatsapp_url}
                onChange={(e) => updateSetting("support_whatsapp_url", e.target.value)}
                placeholder="https://wa.me/233..."
                className="mt-1"
              />
            </div>
            <div>
              <Label>WhatsApp Channel URL</Label>
              <Input
                value={settings.whatsapp_channel_url}
                onChange={(e) => updateSetting("whatsapp_channel_url", e.target.value)}
                placeholder="https://whatsapp.com/channel/..."
                className="mt-1"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <Button
              onClick={saveGeneralSettings}
              disabled={savingGeneral}
              className="gradient-primary text-primary-foreground border-0 gap-2"
            >
              {savingGeneral && <Loader2 className="w-4 h-4 animate-spin" />}
              Save General Settings
            </Button>
          </div>

          <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">App version:</span> v{APP_VERSION_LABEL}
            <span className="mx-2">·</span>
            Built {new Date(APP_BUILD_TIME).toLocaleString()}
          </div>
        </div>

        {/* 5. Change Password (Dedicated Card Action) */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Change Password</h2>
          </div>
          <p className="text-xs text-muted-foreground">Update your admin login password.</p>
          <div>
            <Label>Current Password</Label>
            <div className="relative mt-1">
              <Input
                type={showCurrentPw ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw(!showCurrentPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label>New Password</Label>
            <div className="relative mt-1">
              <Input
                type={showNewPw ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNewPw(!showNewPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label>Confirm New Password</Label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="mt-1"
            />
          </div>
          <Button
            onClick={handleChangePassword}
            disabled={changingPassword}
            variant="outline"
            className="gap-2"
          >
            {changingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
            Change Password
          </Button>
        </div>

        {/* 6. Diagnostics Approval Card */}
        <DiagnosticsApprovalCard />
      </div>
    </AdminLayout>
  );
}
