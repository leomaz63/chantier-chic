import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { LanguageToggle } from '@/components/LanguageToggle';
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
      <div className="bg-accent text-accent-foreground p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LayoutDashboard className="w-6 h-6 text-primary" />
          <span className="font-bold text-lg">{t('admin.dashboard')}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <Button variant="ghost" size="icon" onClick={logout} className="text-accent-foreground hover:text-primary">
            <LogOut className="w-5 h-5" />
          </Button>
        </div>
      </div>

      <div className="p-4 max-w-6xl mx-auto">
        <Tabs defaultValue="dashboard">
          <TabsList className="w-full grid grid-cols-6 mb-4">
            <TabsTrigger value="dashboard" className="flex items-center gap-1">
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden sm:inline">{t('admin.dashboard')}</span>
            </TabsTrigger>
            <TabsTrigger value="sites" className="flex items-center gap-1">
              <Building2 className="w-4 h-4" />
              <span className="hidden sm:inline">{t('common.sites')}</span>
            </TabsTrigger>
            <TabsTrigger value="workers" className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">{t('common.workers')}</span>
            </TabsTrigger>
            <TabsTrigger value="payments" className="flex items-center gap-1">
              <Euro className="w-4 h-4" />
              <span className="hidden sm:inline">{t('admin.payments')}</span>
            </TabsTrigger>
            <TabsTrigger value="photos" className="flex items-center gap-1">
              <Image className="w-4 h-4" />
              <span className="hidden sm:inline">{t('admin.photos')}</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-1">
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">{t('common.settings')}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard"><AdminDashboard /></TabsContent>
          <TabsContent value="sites"><AdminSites /></TabsContent>
          <TabsContent value="workers"><AdminWorkers /></TabsContent>
          <TabsContent value="payments"><AdminPayments /></TabsContent>
          <TabsContent value="photos"><AdminPhotoFeed /></TabsContent>
          <TabsContent value="settings"><AdminSettings /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminPanel;
