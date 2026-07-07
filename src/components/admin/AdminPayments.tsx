import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Euro, Plus, TrendingUp, TrendingDown } from 'lucide-react';
import { toast } from 'sonner';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

const AdminPayments: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [showAdd, setShowAdd] = useState(false);
  const [payWorker, setPayWorker] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [payNotes, setPayNotes] = useState('');

  const monthStart = format(startOfMonth(new Date(selectedMonth + '-01')), 'yyyy-MM-dd');
  const monthEnd = format(endOfMonth(new Date(selectedMonth + '-01')), 'yyyy-MM-dd');

  const { data: workers } = useQuery({
    queryKey: ['workers-active'],
    queryFn: async () => {
      const { data } = await supabase.from('workers').select('*').eq('is_active', true).order('name');
      return data || [];
    },
  });

  const { data: payments } = useQuery({
    queryKey: ['payments', monthStart, monthEnd],
    queryFn: async () => {
      const { data } = await supabase
        .from('salary_payments')
        .select('*, workers(name)')
        .gte('payment_date', monthStart)
        .lte('payment_date', monthEnd)
        .order('payment_date', { ascending: false });
      return data || [];
    },
  });

  const { data: attendance } = useQuery({
    queryKey: ['attendance-all', monthStart, monthEnd],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, workers(name)')
        .gte('date', monthStart)
        .lte('date', monthEnd);
      return data || [];
    },
  });

  const { data: rates } = useQuery({
    queryKey: ['worker-rates-all'],
    queryFn: async () => {
      const { data } = await supabase.from('worker_rates').select('*');
      return data || [];
    },
  });

  const { data: settings } = useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('*');
      const map: Record<string, string> = {};
      data?.forEach((s: any) => { map[s.key] = s.value; });
      return map;
    },
  });

  const gdRate = parseFloat(settings?.grand_deplacement_daily_rate || '90');

  const addPayment = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('salary_payments').insert({
        worker_id: payWorker,
        amount: parseFloat(payAmount),
        payment_date: payDate,
        notes: payNotes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('admin.paymentAdded'));
      setShowAdd(false);
      setPayWorker('');
      setPayAmount('');
      setPayNotes('');
      queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
  });

  // Calculate due per worker
  const workerBalances = React.useMemo(() => {
    if (!workers) return [];
    return workers.map((w: any) => {
      const workerAttendance = attendance?.filter((a: any) => a.worker_id === w.id) || [];
      const workerRates = rates?.filter((r: any) => r.worker_id === w.id) || [];

      let totalDue = 0;
      let days = 0;
      workerAttendance.forEach((a: any) => {
        const fraction = Number(a.day_fraction ?? 1);
        days += fraction;
        const rate = workerRates.find((r: any) => r.chantier_id === a.chantier_id);
        totalDue += rate ? Number(rate.daily_rate) * fraction : 0;
        // Le grand déplacement est une indemnité journalière : versée en entier
        // dès qu'il y a présence sur site ce jour-là, même en demi-journée.
        if (a.is_grand_deplacement) totalDue += gdRate;
      });

      const totalPaid = payments?.filter((p: any) => p.worker_id === w.id).reduce((s: number, p: any) => s + Number(p.amount), 0) || 0;
      const balance = totalPaid - totalDue;

      return { id: w.id, name: w.name, totalDue, totalPaid, balance, days };
    });
  }, [workers, attendance, rates, payments, gdRate]);

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), i, 1);
    return { value: format(d, 'yyyy-MM'), label: format(d, 'MMMM yyyy') };
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Dialog open={showAdd} onOpenChange={setShowAdd}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" />{t('admin.addPayment')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('admin.addPayment')}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <Select value={payWorker} onValueChange={setPayWorker}>
                <SelectTrigger><SelectValue placeholder={t('common.worker')} /></SelectTrigger>
                <SelectContent>
                  {workers?.map((w: any) => (
                    <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" placeholder={t('common.amount') + ' (€)'} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              <Input placeholder="Notes" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
              <Button className="w-full" onClick={() => addPayment.mutate()} disabled={!payWorker || !payAmount}>
                {t('common.save')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Worker balances */}
      <div className="grid gap-3 sm:grid-cols-2">
        {workerBalances.map((w) => (
          <Card key={w.id}>
            <CardContent className="py-4">
              <p className="font-bold text-foreground text-lg">{w.name}</p>
              <div className="grid grid-cols-3 gap-2 mt-2 text-sm">
                <div>
                  <p className="text-muted-foreground">{t('admin.totalDue')}</p>
                  <p className="font-semibold text-foreground">{w.totalDue.toFixed(0)}€</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('admin.totalPaid')}</p>
                  <p className="font-semibold text-foreground">{w.totalPaid.toFixed(0)}€</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('admin.balance')}</p>
                  <div className="flex items-center gap-1">
                    {w.balance >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-green-600" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-destructive" />
                    )}
                    <p className={`font-semibold ${w.balance >= 0 ? 'text-green-600' : 'text-destructive'}`}>
                      {Math.abs(w.balance).toFixed(0)}€
                    </p>
                  </div>
                  <Badge variant={w.balance >= 0 ? 'default' : 'destructive'} className="text-xs mt-1">
                    {w.balance >= 0 ? t('admin.overpaid') : t('admin.underpaid')}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Payment history */}
      {payments && payments.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-foreground">{t('admin.payments')}</h3>
          {payments.map((p: any) => (
            <Card key={p.id}>
              <CardContent className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground">{p.workers?.name}</p>
                  <p className="text-xs text-muted-foreground">{p.notes}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-primary">{Number(p.amount).toFixed(0)}€</p>
                  <p className="text-xs text-muted-foreground">{format(new Date(p.payment_date), 'dd/MM/yyyy')}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminPayments;
