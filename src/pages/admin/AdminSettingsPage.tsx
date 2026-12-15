import { useState, useEffect } from 'react';
import { AdminLayout } from '@/components/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Mail, Send, ExternalLink, Megaphone } from 'lucide-react';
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
    } catch (err: any) {
      toast({ title: 'Password change failed', description: err?.message || 'Something went wrong. Please try again.', variant: 'destructive' });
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

  return (
    <AdminLayout>
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Platform Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">Configure global application settings and preferences.</p>
        </div>

        {/* Customer Access Control */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Customer Access Control</h2>
          </div>
          <p className="text-xs text-muted-foreground">Control how new customers register and access the platform.</p>
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm font-medium">Require Email Verification</Label>
                <p className="text-xs text-muted-foreground">Customers must verify their email address before logging in.</p>
              </div>
              <Switch
                checked={settings.require_email_verification === 'true'}
                onCheckedChange={checked => toggleAndSave('require_email_verification', checked)}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm font-medium">Require Admin Approval</Label>
                <p className="text-xs text-muted-foreground">New accounts remain pending until an admin approves them.</p>
              </div>
              <Switch
                checked={settings.require_admin_approval === 'true'}
                onCheckedChange={checked => toggleAndSave('require_admin_approval', checked)}
              />
            </div>
          </div>
        </div>

        {/* Service Notice Modal Settings */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Service Notice Modal</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure the modal dialog shown to visitors and PWA users upon arrival.
          </p>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm font-medium">Enable Service Notice</Label>
                <p className="text-xs text-muted-foreground">
                  When enabled, visitors will see the notice popup dialog once per session.
                </p>
              </div>
              <Switch
                checked={settings.announcement_enabled === 'true'}
                onCheckedChange={checked => updateSetting('announcement_enabled', checked ? 'true' : 'false')}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Notice Style</Label>
              <p className="text-xs text-muted-foreground mb-1.5">
                Controls the pill badge label, icon, and button color in the service notice popup.
              </p>
              <Select
                value={settings.announcement_type || 'active'}
                onValueChange={val => updateSetting('announcement_type', val)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select notice style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active / Open (Green — Service Active)</SelectItem>
                  <SelectItem value="info">Info (Blue — Announcement)</SelectItem>
                  <SelectItem value="warning">Warning (Amber — Advisory Notice)</SelectItem>
                  <SelectItem value="urgent">Urgent (Red — Maintenance / Downtime)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Announcement Title</Label>
                <span className={`text-xs ${titleLength >= 60 ? 'text-destructive font-semibold' : titleLength >= 50 ? 'text-amber-500' : 'text-muted-foreground'}`}>
                  {titleLength}/60 characters
                </span>
              </div>
              <Input
                value={settings.announcement_title || ''}
                maxLength={60}
                onChange={e => updateSetting('announcement_title', e.target.value)}
                placeholder="e.g. Delivery is instant across all networks"
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Shown as the main heading beneath the badge. Maximum 60 characters.
              </p>
            </div>

            <div>
              <Label className="text-sm font-medium">Announcement Message</Label>
              <Textarea
                value={settings.announcement_message || ''}
                onChange={e => updateSetting('announcement_message', e.target.value)}
                placeholder="We are open... All services are available:&#10;• MTN Data&#10;• Telecel Data&#10;• AirtelTigo Data&#10;• MTN AFA Registration"
                rows={4}
                className="mt-1 font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground mt-1">
                The body of your notice. Bullet points (•) will be formatted onto clean individual lines in the popup.
              </p>
            </div>
          </div>
        </div>

        {/* Email Notifications */}
        <div className="glass-card glow-border p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-display font-semibold text-foreground">Email Notifications</h2>
          </div>
          <p className="text-xs text-muted-foreground">Configure automated emails sent to customers.</p>
          <div className="space-y-4">
            <div>
              <Label>Sender Email Address</Label>
              <Input value={settings.notification_sender_email} onChange={e => updateSetting('notification_sender_email', e.target.value)} placeholder="notifications@yourdomain.com" className="mt-1" />
              <p className="text-xs text-muted-foreground mt-1">Must be a verified sender domain in your transactional email service.</p>
            </div>
            <div>
              <Label>Sender Display Name</Label>
              <Input value={settings.notification_sender_name} onChange={e => updateSetting('notification_sender_name', e.target.value)} placeholder="DATA360" className="mt-1" />
            </div>
            <div className="border-t border-border/50 pt-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium">Send Account Approval Email</Label>
                  <p className="text-xs text-muted-foreground">Notify customers when their account is approved by an admin.</p>
                </div>
                <Switch checked={settings.send_email_on_approval === 'true'} onCheckedChange={checked => toggleAndSave('send_email_on_approval', checked)} />
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium">Send Verification Email</Label>
                  <p className="text-xs text-muted-foreground">Send an email verification link upon registration.</p>
                </div>
                <Switch checked={settings.send_email_on_verification === 'true'} onCheckedChange={checked => toggleAndSave('send_email_on_verification', checked)} />
              </div>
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
