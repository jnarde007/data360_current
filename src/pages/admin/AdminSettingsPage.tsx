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
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Mail, Megaphone } from 'lucide-react';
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
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast({ title: 'All fields required', description: 'Please fill in your current password, new password, and confirmation.', variant: 'destructive' }); return;
    }
    if (newPassword.length < 6) {
      toast({ title: 'Password too short', description: 'Your new password must be at least 6 characters long.', variant: 'destructive' }); return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Passwords do not match', description: 'Please ensure your new password and confirmation are identical.', variant: 'destructive' }); return;
    }
    setChangingPassword(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) throw new Error('Not authenticated');
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword });
      if (signInError) { toast({ title: 'Incorrect current password', description: 'The current password you entered is wrong. Please try again.', variant: 'destructive' }); setChangingPassword(false); return; }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast({ title: 'Password changed successfully', description: 'Your password has been updated.', variant: 'success' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      toast({ title: 'Password change failed', description: msg, variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  const updateSetting = (key: keyof Settings, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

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
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  const titleLength = (settings.announcement_title || '').length;
  const isTitleMax = titleLength >= 60;

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-4xl pb-16">
        <div>
          <h1 className="text-2xl font-bold font-display text-foreground">Platform Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">Configure global application parameters and system defaults.</p>
        </div>

        {/* Service Notice Modal Settings */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-display font-semibold text-foreground">Service Notice Modal</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-medium">
                {settings.announcement_enabled === 'true' ? 'Active' : 'Disabled'}
              </span>
              <Switch
                checked={settings.announcement_enabled === 'true'}
                onCheckedChange={(checked) => toggleAndSave('announcement_enabled', checked)}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Display a clean modal notice for system alerts, network availability, or maintenance updates.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2">
            {/* Notice Style */}
            <div>
              <Label className="text-xs font-medium">Notice Style</Label>
              <Select
                value={settings.announcement_type || 'active'}
                onValueChange={(val) => updateSetting('announcement_type', val)}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Select style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active / Open (Green — Service Active)</SelectItem>
                  <SelectItem value="info">Info (Blue — Announcement)</SelectItem>
                  <SelectItem value="warning">Warning (Amber — Advisory Notice)</SelectItem>
                  <SelectItem value="urgent">Urgent (Red — Maintenance / Downtime)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                Controls the badge label, icon, and button color in the popup dialog.
              </p>
            </div>

            {/* Announcement Title with 60-char counter and limit */}
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground">Notice Heading / Title</Label>
                <span className={`text-[11px] font-mono ${isTitleMax ? 'text-destructive font-bold' : 'text-muted-foreground'}`}>
                  {titleLength} / 60
                </span>
              </div>
              <Input
                value={settings.announcement_title}
                onChange={(e) => updateSetting('announcement_title', e.target.value)}
                placeholder="e.g. Delivery is instant across all networks"
                maxLength={60}
                className={`mt-1.5 ${isTitleMax ? 'border-destructive focus-visible:ring-destructive' : ''}`}
              />
              {isTitleMax ? (
                <p className="text-[11px] text-destructive mt-1 font-medium">
                  Maximum 60 characters reached. Short titles display cleanly on mobile screens.
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground mt-1">
                  Keep it concise (max 60 characters). Defaults to "Service Update" if blank.
                </p>
              )}
            </div>

            {/* Announcement Message */}
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground">Notice Message</Label>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {(settings.announcement_message || '').length} characters
                </span>
              </div>
              <Textarea
                value={settings.announcement_message}
                onChange={(e) => updateSetting('announcement_message', e.target.value)}
                placeholder="We are open. All services are available:&#10;• MTN Data&#10;• Telecel Data"
                rows={5}
                className="mt-1.5 font-sans"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Supports bullet points (•) and line breaks. Will pop up cleanly once per visit.
              </p>
            </div>
          </div>
        </div>

        {/* Customer Access Control */}
        <div className="glass-card glow-border p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Customer Access Control</h2>
          </div>
          <p className="text-xs text-muted-foreground">Control requirements for customer registration and account access.</p>
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Require Email Verification</p>
                <p className="text-xs text-muted-foreground mt-0.5">Customers must verify their email before logging in.</p>
              </div>
              <Switch
                checked={settings.require_email_verification === 'true'}
                onCheckedChange={(checked) => toggleAndSave('require_email_verification', checked)}
              />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Require Admin Approval</p>
                <p className="text-xs text-muted-foreground mt-0.5">New signups remain pending until an admin approves them.</p>
              </div>
              <Switch
                checked={settings.require_admin_approval === 'true'}
                onCheckedChange={(checked) => toggleAndSave('require_admin_approval', checked)}
              />
            </div>
          </div>
        </div>

        {/* Email Notifications */}
        <div className="glass-card glow-border p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Email Notifications</h2>
          </div>
          <p className="text-xs text-muted-foreground">Configure automated emails sent to customers.</p>
          <div className="space-y-3">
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
