import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { Users, Building2, Calendar, Euro } from 'lucide-react';
import { format, startOfMonth, endOfMonth } from 'date-fns';

const AdminDashboard: React.FC = () => {
  const { t } = useLanguage();
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  const monthStart = format(startOfMonth(new Date(selectedMonth + '-01')), 'yyyy-MM-dd');
  const monthEnd = format(endOfMonth(new Date(selectedMonth + '-01')), 'yyyy-MM-dd');

  const { data: attendance } = useQuery({
    queryKey: ['attendance-all', monthStart, monthEnd],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, workers(name), chantiers(name)')
        .gte('date', monthStart)
        .lte('date', monthEnd)
        .order('date', { ascending: false });
      return data || [];
    },
  });

  const { data: rates } = useQuery({
    queryKey: ['worker-rates-all'],
    queryFn: async () => {
      const { data } = await supabase
        .from('worker_rates')
        .select('*, workers(name), chantiers(name)');
      return data || [];
    },
  });

  // Stats per worker
  const workerStats = React.useMemo(() => {
    if (!attendance) return [];
    const map = new Map<string, { name: string; days: number; sites: Set<string> }>();
    attendance.forEach((a: any) => {
      const wName = a.workers?.name || 'Unknown';
      const existing = map.get(a.worker_id) || { name: wName, days: 0, sites: new Set<string>() };
      existing.days += Number(a.day_fraction ?? 1);
      existing.sites.add(a.chantier_id);
      map.set(a.worker_id, existing);
    });
    return Array.from(map.entries()).map(([id, data]) => {
      const workerRates = rates?.filter((r: any) => r.worker_id === id) || [];
      const totalCost = workerRates.reduce((sum: number, r: any) => {
        const daysOnSite = attendance!
          .filter((a: any) => a.worker_id === id && a.chantier_id === r.chantier_id)
          .reduce((d: number, a: any) => d + Number(a.day_fraction ?? 1), 0);
        return sum + daysOnSite * Number(r.daily_rate);
      }, 0);
      return { id, name: data.name, days: data.days, sites: data.sites.size, cost: totalCost };
    });
  }, [attendance, rates]);

  // Stats per chantier
  const siteStats = React.useMemo(() => {
    if (!attendance) return [];
    const map = new Map<string, { name: string; days: number; workers: Set<string> }>();
    attendance.forEach((a: any) => {
      const cName = a.chantiers?.name || 'Unknown';
      const existing = map.get(a.chantier_id) || { name: cName, days: 0, workers: new Set<string>() };
      existing.days += Number(a.day_fraction ?? 1);
      existing.workers.add(a.worker_id);
      map.set(a.chantier_id, existing);
    });
    return Array.from(map.entries()).map(([id, data]) => {
      const siteRates = rates?.filter((r: any) => r.chantier_id === id) || [];
      const totalCost = siteRates.reduce((sum: number, r: any) => {
        const daysOnSite = attendance!
          .filter((a: any) => a.chantier_id === id && a.worker_id === r.worker_id)
          .reduce((d: number, a: any) => d + Number(a.day_fraction ?? 1), 0);
        return sum + daysOnSite * Number(r.daily_rate);
      }, 0);
      return { id, name: data.name, manDays: data.days, workers: data.workers.size, cost: totalCost };
    });
  }, [attendance, rates]);

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), i, 1);
    return { value: format(d, 'yyyy-MM'), label: format(d, 'MMMM yyyy') };
  });

  return (
    <div className="space-y-6">
      {/* Month selector */}
      <div className="flex items-center gap-3">
        <Calendar className="w-5 h-5 text-primary" />
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Per Worker */}
      <div>
        <h3 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          {t('admin.perWorker')}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {workerStats.map((w) => (
            <Card key={w.id}>
              <CardContent className="py-4">
                <p className="font-bold text-foreground text-lg">{w.name}</p>
                <div className="grid grid-cols-3 gap-2 mt-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">{t('admin.daysWorked')}</p>
                    <p className="font-semibold text-foreground">{w.days}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t('common.sites')}</p>
                    <p className="font-semibold text-foreground">{w.sites}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t('common.cost')}</p>
                    <p className="font-semibold text-primary">{w.cost}€</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {workerStats.length === 0 && (
            <p className="text-muted-foreground col-span-2 text-center py-4">{t('common.noData')}</p>
          )}
        </div>
      </div>

      {/* Per Site */}
      <div>
        <h3 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" />
          {t('admin.perSite')}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {siteStats.map((s) => (
            <Card key={s.id}>
              <CardContent className="py-4">
                <p className="font-bold text-foreground text-lg">{s.name}</p>
                <div className="grid grid-cols-3 gap-2 mt-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">{t('admin.workerCount')}</p>
                    <p className="font-semibold text-foreground">{s.workers}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t('admin.manDays')}</p>
                    <p className="font-semibold text-foreground">{s.manDays}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{t('common.cost')}</p>
                    <p className="font-semibold text-primary">{s.cost}€</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {siteStats.length === 0 && (
            <p className="text-muted-foreground col-span-2 text-center py-4">{t('common.noData')}</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
