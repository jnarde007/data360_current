import { useState, useEffect } from 'react';
import { AdminLayout } from '@/components/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Mail,
  Send,
  Megaphone,
  CheckCircle2,
  Info,
  AlertTriangle,
  AlertCircle,
} from 'lucide-react';
import { APP_BUILD_TIME, APP_VERSION_LABEL } from '@/lib/app-version';
import { DiagnosticsApprovalCard } from '@/components/admin/DiagnosticsApprovalCard';

interface Settings {
  brand_name: string;
  affiliate_rate: string;
  support_whatsapp_url: string;
  whatsapp_channel_url: string;
  require_email_verification: string;
  require_admin_approval: string;
  notification_sender_email: string;
  notification_sender_name: string;
  send_email_on_approval: string;
  send_email_on_verification: string;
  announcement_enabled: string;
  announcement_title: string;
  announcement_message: string;
  announcement_type: string;
}

const defaultSettings: Settings = {
  brand_name: 'DATA360',
  affiliate_rate: '5',
  support_whatsapp_url: '',
  whatsapp_channel_url: '',
  require_email_verification: 'false',
  require_admin_approval: 'false',
  notification_sender_email: '',
  notification_sender_name: 'DATA360',
  send_email_on_approval: 'false',
  send_email_on_verification: 'false',
  announcement_enabled: 'false',
  announcement_title: '',
  announcement_message: '',
  announcement_type: 'active',
};

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    try {
      const { data, error } = await supabase.from('platform_settings').select('key, value');
      if (error) throw error;
      if (data) {
        const loaded: Record<string, string> = {};
        data.forEach((row: { key: string; value: string }) => { loaded[row.key] = row.value; });
        setSettings(prev => ({ ...prev, ...loaded }));
      }
    } catch {
      toast({ title: 'Unable to load settings', description: 'Please refresh the page and try again.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const [key, value] of Object.entries(settings)) {
        const { error } = await supabase
          .from('platform_settings')
          .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
        if (error) throw error;
      }
      toast({ title: 'Settings saved successfully', description: 'All platform settings have been updated.', variant: 'success' });
    } catch {
      toast({ title: 'Failed to save settings', description: 'An error occurred while saving. Please try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword) {
      toast({ title: 'Current password required', description: 'Please enter your current password.', variant: 'destructive' });
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      toast({ title: 'Password too short', description: 'New password must be at least 6 characters.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Passwords do not match', description: 'Please ensure both passwords match.', variant: 'destructive' });
      return;
    }

    setChangingPassword(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('No authenticated user found');

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (signInError) throw new Error('Current password is incorrect');

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast({ title: 'Password changed successfully', description: 'Your password has been updated.', variant: 'success' });
    } catch (err: any) {
      toast({ title: 'Password change failed', description: err?.message || 'Something went wrong. Please try again.', variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  const updateSetting = (key: keyof Settings, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  // Auto-save access control toggles immediately
  const toggleAndSave = async (key: keyof Settings, checked: boolean) => {
    const value = checked ? 'true' : 'false';
    setSettings(prev => ({ ...prev, [key]: value }));
    try {
      const { error } = await supabase
        .from('platform_settings')
        .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw error;
      toast({ title: 'Setting updated', description: 'The setting has been saved successfully.', variant: 'success' });
    } catch {
      setSettings(prev => ({ ...prev, [key]: checked ? 'false' : 'true' }));
      toast({ title: 'Failed to save setting', description: 'The change could not be applied. Please try again.', variant: 'destructive' });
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

  return (
    <AdminLayout>
      <div className="max-w-2xl space-y-6">
        <h1 className="text-2xl font-display font-bold text-foreground">Platform Settings</h1>

        {/* Customer Access Control */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Customer Access Control</h2>
          </div>
          <p className="text-xs text-muted-foreground">Control how new customers gain access to the platform. Both toggles are independent and can be combined.</p>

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
                checked={settings.require_email_verification === 'true'}
                onCheckedChange={(checked) => toggleAndSave('require_email_verification', checked)}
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
                checked={settings.require_admin_approval === 'true'}
                onCheckedChange={(checked) => toggleAndSave('require_admin_approval', checked)}
              />
            </div>
          </div>

          <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-xs font-medium text-muted-foreground">
              Current mode:{' '}
              <span className="text-foreground">
                {settings.require_email_verification !== 'true' && settings.require_admin_approval !== 'true' && 'Open access — customers can sign up and use the platform immediately.'}
                {settings.require_email_verification === 'true' && settings.require_admin_approval !== 'true' && 'Email verification required before access.'}
                {settings.require_email_verification !== 'true' && settings.require_admin_approval === 'true' && 'Admin approval required before access.'}
                {settings.require_email_verification === 'true' && settings.require_admin_approval === 'true' && 'Email verification + admin approval required before access.'}
              </span>
            </p>
          </div>
        </div>

        {/* Service Notice Settings */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Service Notice Modal</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure the notice popup dialog shown to customers across the website.
          </p>

          <div className="space-y-4">
            {/* Enable Service Notice */}
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Enable Service Notice</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  When enabled, visitors will see the notice popup once per session upon visiting the website.
                </p>
              </div>
              <Switch
                checked={settings.announcement_enabled === 'true'}
                onCheckedChange={(checked) => updateSetting('announcement_enabled', checked ? 'true' : 'false')}
              />
            </div>

            {/* Notice Style */}
            <div>
              <Label>Notice Style</Label>
              <Select
                value={settings.announcement_type || 'active'}
                onValueChange={(val) => updateSetting('announcement_type', val)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Active / Open (Green — Service Active)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="info">
                    <span className="flex items-center gap-2">
                      <Info className="w-4 h-4 text-sky-600" />
                      <span>Info (Blue — Announcement)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="warning">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>Warning (Amber — Advisory Notice)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="urgent">
                    <span className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>Urgent (Red — Maintenance / Downtime)</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Controls the status badge label, icon, and accent color inside the notice popup modal.
              </p>
            </div>

            {/* Announcement Title */}
            <div>
              <Label>Announcement Title</Label>
              <Input
                value={settings.announcement_title}
                onChange={(e) => updateSetting('announcement_title', e.target.value)}
                placeholder="e.g. All Services Available or Scheduled Maintenance"
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Main heading displayed in the popup dialog. Defaults to "Service Update" if left empty.
              </p>
            </div>

            {/* Announcement Message */}
            <div>
              <Label>Announcement Message</Label>
              <Textarea
                value={settings.announcement_message}
                onChange={(e) => updateSetting('announcement_message', e.target.value)}
                placeholder="Enter notice details. Supports bullet points (•) and paragraphs..."
                rows={4}
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                This message is displayed as a clean modal popup to visitors once per session. Supports paragraphs and bullet points (•).
              </p>
            </div>
          </div>
        </div>

        {/* Email Notifications */}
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
              <Input value={settings.notification_sender_email} onChange={e => updateSetting('notification_sender_email', e.target.value)} placeholder="e.g. notify@yourdomain.com" className="mt-1" />
              <p className="text-[11px] text-muted-foreground mt-1">The email address notifications will be sent from.</p>
            </div>
            <div>
              <Label>Sender Display Name</Label>
              <Input value={settings.notification_sender_name} onChange={e => updateSetting('notification_sender_name', e.target.value)} placeholder="e.g. DATA360" className="mt-1" />
              <p className="text-[11px] text-muted-foreground mt-1">The name shown in the "From" field of notification emails.</p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-foreground">Notification Triggers</p>
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Account Approved</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Send an email when an admin approves a customer account.</p>
                </div>
              </div>
              <Switch
                checked={settings.send_email_on_approval === 'true'}
                onCheckedChange={(checked) => toggleAndSave('send_email_on_approval', checked)}
              />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-foreground">Email Verified</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Send a confirmation email when a customer's email is successfully verified.</p>
                </div>
              </div>
              <Switch
                checked={settings.send_email_on_verification === 'true'}
                onCheckedChange={(checked) => toggleAndSave('send_email_on_verification', checked)}
              />
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Change Password</h2>
          </div>
          <p className="text-xs text-muted-foreground">Update your admin login password.</p>
          <div>
            <Label>Current Password</Label>
            <div className="relative mt-1">
              <Input type={showCurrentPw ? 'text' : 'password'} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Enter current password" className="pr-10" />
              <button type="button" onClick={() => setShowCurrentPw(!showCurrentPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label>New Password</Label>
            <div className="relative mt-1">
              <Input type={showNewPw ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Enter new password" className="pr-10" />
              <button type="button" onClick={() => setShowNewPw(!showNewPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <Label>Confirm New Password</Label>
            <Input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirm new password" className="mt-1" />
          </div>
          <Button onClick={handleChangePassword} disabled={changingPassword} variant="outline" className="gap-2">
            {changingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
            Change Password
          </Button>
        </div>

        {/* General Settings */}
        <div className="glass-card glow-border p-5 space-y-5">
          <h2 className="text-lg font-display font-semibold text-foreground">General</h2>
          <div>
            <Label>Brand Name</Label>
            <Input value={settings.brand_name} onChange={e => updateSetting('brand_name', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label>Affiliate Commission Rate (%)</Label>
            <Input type="number" value={settings.affiliate_rate} onChange={e => updateSetting('affiliate_rate', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label>WhatsApp Support URL</Label>
            <Input value={settings.support_whatsapp_url} onChange={e => updateSetting('support_whatsapp_url', e.target.value)} placeholder="https://wa.me/233..." className="mt-1" />
          </div>
          <div>
            <Label>WhatsApp Channel URL</Label>
            <Input value={settings.whatsapp_channel_url} onChange={e => updateSetting('whatsapp_channel_url', e.target.value)} placeholder="https://whatsapp.com/channel/..." className="mt-1" />
          </div>
          <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">App version:</span> v{APP_VERSION_LABEL}
            <span className="mx-2">·</span>
            Built {new Date(APP_BUILD_TIME).toLocaleString()}
          </div>
        </div>

        <DiagnosticsApprovalCard />

        <Button onClick={handleSave} disabled={saving} className="gradient-primary text-primary-foreground border-0 gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          Save Settings
        </Button>
      </div>
    </AdminLayout>
  );
}
