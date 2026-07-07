import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Building2, Pencil, ChevronDown, ChevronRight, Archive, FolderOpen } from 'lucide-react';
import SiteDetailDialog from './SiteDetailDialog';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const AdminSites: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [detailSite, setDetailSite] = useState<{ id: string; name: string } | null>(null);

  const { data: chantiers } = useQuery({
    queryKey: ['chantiers-all'],
    queryFn: async () => {
      const { data } = await supabase.from('chantiers').select('*').order('name');
      return data || [];
    },
  });

  const activeSites = chantiers?.filter((c) => c.is_active) || [];
  const archivedSites = chantiers?.filter((c) => !c.is_active) || [];

  const createSite = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('chantiers').insert({ name: newName, address: newAddress || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      setNewName('');
      setNewAddress('');
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['chantiers-all'] });
    },
  });

  const updateSite = useMutation({
    mutationFn: async () => {
      if (!editId) return;
      const { error } = await supabase.from('chantiers').update({ name: editName, address: editAddress || null }).eq('id', editId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.nameUpdated'));
      setEditId(null);
      queryClient.invalidateQueries({ queryKey: ['chantiers-all'] });
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('chantiers').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['chantiers-all'] }),
  });

  const openEdit = (c: any) => {
    setEditId(c.id);
    setEditName(c.name);
    setEditAddress(c.address || '');
  };

  const renderSiteCard = (c: any) => (
    <Card key={c.id}>
      <CardContent className="flex items-center justify-between py-4">
        <div className="flex items-center gap-3">
          <Building2 className="w-5 h-5 text-primary" />
          <div>
            <p className="font-semibold text-foreground">{c.name}</p>
            {c.address && <p className="text-sm text-muted-foreground">{c.address}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setDetailSite({ id: c.id, name: c.name })}>
            <FolderOpen className="w-3 h-3 mr-1" />{t('admin.manageSite')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
            <Pencil className="w-3 h-3" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => toggleActive.mutate({ id: c.id, is_active: !c.is_active })}>
            {c.is_active ? t('admin.archiveSite') : t('admin.activateSite')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-foreground">{t('admin.manageSites')}</h2>
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" />{t('admin.createSite')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('admin.createSite')}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <Input placeholder={t('admin.siteName')} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Input placeholder={t('admin.siteAddress')} value={newAddress} onChange={(e) => setNewAddress(e.target.value)} />
              <Button className="w-full" onClick={() => createSite.mutate()} disabled={!newName.trim()}>{t('common.create')}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <SiteDetailDialog chantier={detailSite} onClose={() => setDetailSite(null)} />

      {/* Edit dialog */}
      <Dialog open={!!editId} onOpenChange={(open) => { if (!open) setEditId(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('admin.editSite')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input placeholder={t('admin.siteName')} value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Input placeholder={t('admin.siteAddress')} value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
            <Button className="w-full" onClick={() => updateSite.mutate()} disabled={!editName.trim()}>{t('common.save')}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Active sites */}
      <div className="grid gap-3">
        {activeSites.map(renderSiteCard)}
        {activeSites.length === 0 && (
          <p className="text-muted-foreground text-center py-8">{t('common.noData')}</p>
        )}
      </div>

      {/* Archived folder */}
      {archivedSites.length > 0 && (
        <Collapsible open={showArchived} onOpenChange={setShowArchived}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              <span className="flex items-center gap-2">
                <Archive className="w-4 h-4" />
                {t('admin.archivedFolder')} ({archivedSites.length})
              </span>
              {showArchived ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 grid gap-3">
            {archivedSites.map(renderSiteCard)}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
};

export default AdminSites;
