import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const AdminSites: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');

  const { data: chantiers } = useQuery({
    queryKey: ['chantiers-all'],
    queryFn: async () => {
      const { data } = await supabase.from('chantiers').select('*').order('name');
      return data || [];
    },
  });

  const createSite = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('chantiers').insert({
        name: newName,
        address: newAddress || null,
      });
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

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('chantiers').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chantiers-all'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-foreground">{t('admin.manageSites')}</h2>
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-1" />
              {t('admin.createSite')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('admin.createSite')}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Input
                placeholder={t('admin.siteName')}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                placeholder={t('admin.siteAddress')}
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
              />
              <Button className="w-full" onClick={() => createSite.mutate()} disabled={!newName.trim()}>
                {t('common.create')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3">
        {chantiers?.map((c) => (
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
                <Badge variant={c.is_active ? 'default' : 'secondary'}>
                  {c.is_active ? t('common.active') : t('common.archived')}
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toggleActive.mutate({ id: c.id, is_active: !c.is_active })}
                >
                  {c.is_active ? t('admin.archiveSite') : t('admin.activateSite')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {(!chantiers || chantiers.length === 0) && (
          <p className="text-muted-foreground text-center py-8">{t('common.noData')}</p>
        )}
      </div>
    </div>
  );
};

export default AdminSites;
