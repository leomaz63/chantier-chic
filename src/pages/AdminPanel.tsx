import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { LanguageToggle } from '@/components/LanguageToggle';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LogOut, LayoutDashboard, Building2, Users, Image, Euro, Settings } from 'lucide-react';
import AdminSites from '@/components/admin/AdminSites';
import AdminWorkers from '@/components/admin/AdminWorkers';
import AdminDashboard from '@/components/admin/AdminDashboard';
import AdminPhotoFeed from '@/components/admin/AdminPhotoFeed';
import AdminPayments from '@/components/admin/AdminPayments';
import AdminSettings from '@/components/admin/AdminSettings';

const AdminPanel: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="gradient-dark text-accent-foreground px-4 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center shadow-primary-glow">
              <LayoutDashboard className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <span className="font-bold text-lg leading-tight block">{t('admin.dashboard')}</span>
              <span className="text-xs text-accent-foreground/60">Administration</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageToggle />
            <Button variant="ghost" size="icon" onClick={logout} className="text-accent-foreground/70 hover:text-accent-foreground hover:bg-accent-foreground/10 rounded-xl">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="p-4 max-w-6xl mx-auto page-enter">
        <Tabs defaultValue="dashboard">
          <TabsList className="w-full flex overflow-x-auto gap-1 mb-6 bg-muted/50 p-1.5 rounded-2xl h-auto border border-border/50">
            {[
              { value: 'dashboard', icon: LayoutDashboard, label: t('admin.dashboard') },
              { value: 'sites', icon: Building2, label: t('common.sites') },
              { value: 'workers', icon: Users, label: t('common.workers') },
              { value: 'payments', icon: Euro, label: t('admin.payments') },
              { value: 'photos', icon: Image, label: t('admin.photos') },
              { value: 'settings', icon: Settings, label: t('common.settings') },
            ].map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex-1 min-w-0 flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-semibold data-[state=active]:bg-card data-[state=active]:shadow-medium data-[state=active]:text-foreground transition-all duration-200"
              >
                <tab.icon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline truncate">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="animate-fade-in">
            <TabsContent value="dashboard"><AdminDashboard /></TabsContent>
            <TabsContent value="sites"><AdminSites /></TabsContent>
            <TabsContent value="workers"><AdminWorkers /></TabsContent>
            <TabsContent value="payments"><AdminPayments /></TabsContent>
            <TabsContent value="photos"><AdminPhotoFeed /></TabsContent>
            <TabsContent value="settings"><AdminSettings /></TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminPanel;
