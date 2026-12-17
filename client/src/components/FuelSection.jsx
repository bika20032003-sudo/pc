import React, { useState, useEffect, useMemo } from 'react';
import {
  Fuel,
  Plus,
  Search,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Printer,
  QrCode,
  Download,
  FileSpreadsheet,
  Car,
  Filter,
  FileText,
  Trash2,
  User,
  Shield,
  X,
  Eye
} from 'lucide-react';
import initialFuelData from '../data/fuel_data.json';
import vehiclesData from '../data/vehicles_data.json';
import { printDocumentInIframe } from '../utils/printHelper';
import { apiFetch, executeApiMutation } from '../utils/apiClient';
import { useResumeSync } from '../utils/useResumeSync';
import { normalizeArabicText } from '../utils/arabicUtils';
import ForceNameAutocomplete from './ForceNameAutocomplete';

const EMPTY_FUEL_STATE = {
  main_balance: 0,
  sub_balance: 0,
  total_consumed: 0,
  shipments: [],
  transactions: []
};

function sanitizeLegacyFuelCache(parsed) {
  if (!parsed || typeof parsed !== 'object') return EMPTY_FUEL_STATE;
  const isLegacySample =
    Number(parsed.main_balance) === 38450 &&
    Number(parsed.sub_balance) === 14200 &&
    Number(parsed.total_consumed) === 12550 &&
    Array.isArray(parsed.shipments) &&
    parsed.shipments.some((s) => String(s?.supplier || '').includes('8840'));
  if (isLegacySample) return EMPTY_FUEL_STATE;
  return {
    main_balance: Number(parsed.main_balance) || 0,
    sub_balance: Number(parsed.sub_balance) || 0,
    total_consumed: Number(parsed.total_consumed) || 0,
    shipments: Array.isArray(parsed.shipments) ? parsed.shipments : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
  };
}

export default function FuelSection({ user, forceMembers = [] }) {
  const [fuelData, setFuelData] = useState(() => {
    try {
      const saved = localStorage.getItem('ubari_fuel_data');
      if (saved) return sanitizeLegacyFuelCache(JSON.parse(saved));
    } catch (_) {}
    return sanitizeLegacyFuelCache(initialFuelData);
  });
  const [fuelNotice, setFuelNotice] = useState(null);

  const showNotice = (type, text) => {
    setFuelNotice({ type, text });
    setTimeout(() => setFuelNotice((prev) => (prev?.text === text ? null : prev)), 4500);
  };

  const [registeredVehicles, setRegisteredVehicles] = useState(() => {
    try {
      const saved = localStorage.getItem('ubari_vehicles_data');
      const parsed = saved ? JSON.parse(saved) : null;
      const hasLegacyFake = Array.isArray(parsed) && parsed.some(v => String(v?.plate_number) === '31597');
      if (Array.isArray(parsed) && parsed.length > 0 && !hasLegacyFake) return parsed;
    } catch (_) {}
    return vehiclesData;
  });

  // Voucher preview modal & QR state
  const [voucherModalTx, setVoucherModalTx] = useState(null);
  const [voucherQrUrl, setVoucherQrUrl] = useState('');

  useEffect(() => {
    if (!voucherModalTx) {
      setVoucherQrUrl('');
      return;
    }
    const qrPayload = [
      'وزارة الداخلية - مديرية أمن أوباري',
      `رقم الواصل: ${voucherModalTx.voucher_no || `FUEL-${voucherModalTx.id}`}`,
      `رقم اللوحة: ${voucherModalTx.plate_number || '---'}`,
      `المركبة: ${voucherModalTx.vehicle_type || '---'}`,
      `المالك: ${voucherModalTx.owner_name || voucherModalTx.department || '---'}`,
      `قائد المركبة: ${voucherModalTx.driver_name || '---'}`,
      `الكمية: ${voucherModalTx.liters} لتر (${voucherModalTx.fuel_type || 'بنزين'})`,
      `المحطة: ${voucherModalTx.station}`
    ].join('\n');
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(qrPayload, { width: 120, margin: 1 }))
      .then(setVoucherQrUrl)
      .catch(() => setVoucherQrUrl(''));
  }, [voucherModalTx]);

  // Sync real fuel state and vehicles fleet from SQLite backend
  const syncFuelAndVehicles = () => {
    apiFetch('/api/fuel')
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        if (json?.success && json.data) {
          setFuelData(json.data);
          try {
            localStorage.setItem('ubari_fuel_data', JSON.stringify(json.data));
          } catch (_) {}
        }
      })
      .catch(() => {});

    apiFetch('/api/vehicles')
      .then(res => (res.ok ? res.json() : null))
      .then(json => {
        if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
          setRegisteredVehicles(json.data);
          try {
            localStorage.setItem('ubari_vehicles_data', JSON.stringify(json.data));
          } catch (_) {}
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    syncFuelAndVehicles();
  }, []);

  useResumeSync(syncFuelAndVehicles, 30000);

  // State for Inbound Shipment
  const [shipmentForm, setShipmentForm] = useState({
    station: 'المحطة الرئيسية',
    fuel_type: 'بنزين 95 ممتاز',
    quantity: '',
    supplier: '',
    date: new Date().toISOString().slice(0, 10)
  });

  // State for Dispense
  const [dispenseForm, setDispenseForm] = useState({
    station: 'المحطة الرئيسية',
    selected_vehicle_id: '',
    plate_number: '',
    owner_name: '',
    department: '',
    driver_name: '',
    vehicle_type: '',
    chassis_number: '',
    model_year: '',
    fuel_type: 'بنزين',
    liters: '',
    odometer: '',
    is_external: false,
    notes: ''
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStation, setFilterStation] = useState('all');
  const [filterDateRange, setFilterDateRange] = useState('all');

  // Compute total inbound counter from shipments or server snapshot
  const totalInboundLiters = useMemo(() => {
    if (Number(fuelData.total_inbound) > 0) return Number(fuelData.total_inbound);
    return (fuelData.shipments || []).reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
  }, [fuelData.total_inbound, fuelData.shipments]);

  const matchedSelectedVehicle = useMemo(() => {
    if (dispenseForm.selected_vehicle_id) {
      return registeredVehicles.find(v => String(v.id) === String(dispenseForm.selected_vehicle_id)) || null;
    }
    const plate = String(dispenseForm.plate_number || '').trim();
    if (!plate) return null;
    return registeredVehicles.find(v => String(v.plate_number || '').trim() === plate) || null;
  }, [dispenseForm.selected_vehicle_id, dispenseForm.plate_number, registeredVehicles]);

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem('ubari_fuel_data', JSON.stringify(fuelData));
  }, [fuelData]);

  const applyVehicleToDispenseForm = (matched, preservePlateText = false) => {
    if (!matched) return;
    const owner = matched.custodian_name || matched.department || '';
    const vFuel = matched.fuel_type === 'ديزل' ? 'ديزل' : 'بنزين';
    setDispenseForm((prev) => ({
      ...prev,
      selected_vehicle_id: String(matched.id),
      plate_number: preservePlateText ? prev.plate_number : (matched.plate_number || ''),
      vehicle_type: matched.vehicle_type || '',
      owner_name: owner,
      department: matched.department || '',
      chassis_number: matched.chassis_number || '',
      model_year: matched.model_year || '',
      driver_name: owner,
      fuel_type: vFuel,
      station: vFuel === 'ديزل' ? 'المحطة الفرعية' : prev.station,
      is_external: false
    }));
  };

  // Handle Quick Select Registered Directorate Vehicle
  const handleSelectRegisteredVehicle = (e) => {
    const vId = e.target.value;
    if (!vId) {
      setDispenseForm((prev) => ({
        ...prev,
        selected_vehicle_id: '',
        plate_number: '',
        owner_name: '',
        department: '',
        chassis_number: '',
        model_year: '',
        driver_name: '',
        vehicle_type: '',
        fuel_type: 'بنزين'
      }));
      return;
    }

    const matched = registeredVehicles.find((v) => String(v.id) === String(vId));
    if (matched) {
      applyVehicleToDispenseForm(matched, false);
    }
  };

  // Handle typing plate number directly — auto-fetch car & owner from Vehicles section
  const handlePlateNumberChange = (val) => {
    const clean = String(val || '').trim();
    const matched = clean
      ? registeredVehicles.find((v) => String(v.plate_number || '').trim() === clean)
      : null;
    if (matched) {
      setDispenseForm((prev) => ({ ...prev, plate_number: val }));
      applyVehicleToDispenseForm(matched, true);
    } else {
      setDispenseForm((prev) => ({
        ...prev,
        plate_number: val,
        selected_vehicle_id: '',
        owner_name: '',
        department: '',
        chassis_number: '',
        model_year: ''
      }));
    }
  };

  // Handle Add Inbound Shipment (synced with SQLite)
  const handleAddShipment = async (e) => {
    e.preventDefault();
    const qty = Number(shipmentForm.quantity);
    if (!qty || qty <= 0) {
      showNotice('error', 'يرجى إدخال كمية صحيحة باللتر');
      return;
    }

    const payload = {
      station: shipmentForm.station,
      fuel_type: shipmentForm.fuel_type,
      quantity: qty,
      supplier: shipmentForm.supplier.trim() || 'شحنة وقود واردة',
      date: shipmentForm.date || new Date().toISOString().slice(0, 10)
    };

    const addMut = await executeApiMutation('/api/fuel/shipment', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (!addMut.offline) {
      if (!addMut.ok && addMut.status !== 404) {
        showNotice('error', addMut.message || 'تعذر تسجيل الشحنة في قاعدة البيانات');
        return;
      }
      if (addMut.ok && addMut.json?.success && addMut.json.data) {
        setFuelData(addMut.json.data);
        setShipmentForm({
          station: 'المحطة الرئيسية',
          fuel_type: 'بنزين 95 ممتاز',
          quantity: '',
          supplier: '',
          date: new Date().toISOString().slice(0, 10)
        });
        showNotice('success', `✅ تم إيداع الشحنة (${qty.toLocaleString('ar-LY')} لتر) وحفظها في قاعدة البيانات المركزية`);
        return;
      }
    }

    const newShipment = { id: Date.now(), ...payload };
    setFuelData((prev) => ({
      ...prev,
      main_balance: shipmentForm.station === 'المحطة الرئيسية' ? prev.main_balance + qty : prev.main_balance,
      sub_balance: shipmentForm.station === 'المحطة الفرعية' ? prev.sub_balance + qty : prev.sub_balance,
      shipments: [newShipment, ...(prev.shipments || [])]
    }));

    setShipmentForm({
      station: 'المحطة الرئيسية',
      fuel_type: 'بنزين 95 ممتاز',
      quantity: '',
      supplier: '',
      date: new Date().toISOString().slice(0, 10)
    });
    showNotice('success', `✅ تم إيداع الشحنة (${qty.toLocaleString('ar-LY')} لتر) في خزان ${shipmentForm.station}`);
  };

  // Handle Delete Inbound Shipment (atomic rollback in SQLite)
  const handleDeleteShipment = async (shipment) => {
    if (!shipment) return;
    const qty = Number(shipment.quantity) || 0;
    const confirmed = window.confirm(
      `هل أنت متأكد من حذف هذه الشحنة وخصم (${qty.toLocaleString('ar-LY')} لتر) من رصيد ${shipment.station}؟`
    );
    if (!confirmed) return;

    const delMut = await executeApiMutation(`/api/fuel/shipment/${shipment.id}`, {
      method: 'DELETE'
    });
    if (!delMut.offline && delMut.status !== 404) {
      if (!delMut.ok) {
        showNotice('error', delMut.message || 'تعذر حذف الشحنة من قاعدة البيانات');
        return;
      }
      if (delMut.json?.success && delMut.json.data) {
        setFuelData(delMut.json.data);
        showNotice('success', '🗑️ تم حذف الشحنة وتحديث رصيد المحطة في قاعدة البيانات');
        return;
      }
    }

    const currentBalance = shipment.station === 'المحطة الفرعية' ? fuelData.sub_balance : fuelData.main_balance;
    if (currentBalance < qty) {
      showNotice('error', `لا يمكن حذف الشحنة لأن الرصيد المتاح في ${shipment.station} أقل من كميتها بعد عمليات صرف سابقة`);
      return;
    }

    setFuelData((prev) => ({
      ...prev,
      main_balance: shipment.station === 'المحطة الرئيسية' ? Math.max(0, prev.main_balance - qty) : prev.main_balance,
      sub_balance: shipment.station === 'المحطة الفرعية' ? Math.max(0, prev.sub_balance - qty) : prev.sub_balance,
      shipments: (prev.shipments || []).filter((s) => String(s.id) !== String(shipment.id))
    }));
    showNotice('success', '🗑️ تم حذف الشحنة وتحديث رصيد المحطة بنجاح');
  };

  const resetDispenseForm = () => {
    setDispenseForm({
      station: 'المحطة الرئيسية',
      selected_vehicle_id: '',
      plate_number: '',
      owner_name: '',
      department: '',
      driver_name: '',
      vehicle_type: '',
      chassis_number: '',
      model_year: '',
      fuel_type: 'بنزين',
      liters: '',
      odometer: '',
      is_external: false,
      notes: ''
    });
  };

  // Handle Dispense (synced atomically with SQLite + opens official voucher)
  const handleDispense = async (e) => {
    e.preventDefault();
    const liters = Number(dispenseForm.liters);
    if (!liters || liters <= 0) {
      showNotice('error', 'يرجى تحديد كمية الوقود المنصرفة باللتر');
      return;
    }

    // Check incoming counter / tank balance
    const currentBalance = dispenseForm.station === 'المحطة الرئيسية' ? fuelData.main_balance : fuelData.sub_balance;
    if (liters > currentBalance) {
      showNotice('error', `الرصيد المتاح في ${dispenseForm.station} (${currentBalance.toLocaleString('ar-LY')} لتر) لا يكفي لصرف ${liters.toLocaleString('ar-LY')} لتر!`);
      return;
    }

    const vMatch = matchedSelectedVehicle;
    const resolvedOwner = dispenseForm.owner_name.trim() || vMatch?.custodian_name || vMatch?.department || '';
    const resolvedDept = dispenseForm.department.trim() || vMatch?.department || '';
    const resolvedDriver = dispenseForm.driver_name.trim() || resolvedOwner || 'قائد المركبة';

    const dispensePayload = {
      station: dispenseForm.station,
      vehicle_id: vMatch?.id || dispenseForm.selected_vehicle_id || undefined,
      plate_number: dispenseForm.plate_number.trim() || vMatch?.plate_number || 'بدون لوحة',
      owner_name: resolvedOwner,
      department: resolvedDept,
      driver_name: resolvedDriver,
      vehicle_type: dispenseForm.vehicle_type.trim() || vMatch?.vehicle_type || 'مركبة أمنية',
      chassis_number: dispenseForm.chassis_number.trim() || vMatch?.chassis_number || '',
      model_year: dispenseForm.model_year.trim() || vMatch?.model_year || '',
      fuel_type: dispenseForm.fuel_type || vMatch?.fuel_type || 'بنزين',
      liters,
      odometer: Number(dispenseForm.odometer) || 0,
      is_external: dispenseForm.is_external,
      notes: dispenseForm.notes || ''
    };

    try {
      const mut = await executeApiMutation('/api/fuel/dispense', {
        method: 'POST',
        body: JSON.stringify(dispensePayload)
      });
      if (!mut.offline && mut.status !== 404) {
        if (!mut.ok) {
          showNotice('error', mut.message || 'تعذر تنفيذ عملية الصرف على الخادم');
          return;
        }
        if (mut.json?.success && mut.json.data) {
          setFuelData(mut.json.data);
          resetDispenseForm();
          const createdTx = mut.json.transaction || mut.json.data.transactions?.[0];
          if (createdTx) setVoucherModalTx(createdTx);
          showNotice('success', `✅ تم خصم ${liters} لتر من ${dispensePayload.station} وإصدار الواصل رقم: ${createdTx?.voucher_no || ''}`);
          return;
        }
      }
    } catch (_) {}

    const balanceBefore = currentBalance;
    const balanceAfter = Math.max(0, currentBalance - liters);
    const newTx = {
      id: Date.now(),
      voucher_no: `FUEL-${new Date().getFullYear()}-${String((fuelData.transactions?.length || 0) + 1).padStart(4, '0')}`,
      ...dispensePayload,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      date: new Date().toISOString()
    };

    setFuelData((prev) => ({
      ...prev,
      main_balance: dispenseForm.station === 'المحطة الرئيسية' ? prev.main_balance - liters : prev.main_balance,
      sub_balance: dispenseForm.station === 'المحطة الفرعية' ? prev.sub_balance - liters : prev.sub_balance,
      total_consumed: prev.total_consumed + liters,
      transactions: [newTx, ...(prev.transactions || [])]
    }));

    resetDispenseForm();
    setVoucherModalTx(newTx);
    showNotice('success', `✅ تم خصم ${liters} لتر من العداد الوارد وإصدار الواصل رقم: ${newTx.voucher_no}`);
  };

  // Handle Delete Transaction (refunds liters back to station incoming counter)
  const handleDeleteTransaction = async (tx) => {
    if (!tx) return;
    const liters = Number(tx.liters) || 0;
    const confirmed = window.confirm(
      `هل أنت متأكد من إلغاء الواصل (${tx.voucher_no || tx.id}) وإرجاع (${liters.toLocaleString('ar-LY')} لتر) إلى رصيد ${tx.station}؟`
    );
    if (!confirmed) return;

    const delMut = await executeApiMutation(`/api/fuel/transaction/${tx.id}`, {
      method: 'DELETE'
    });
    if (!delMut.offline && delMut.status !== 404) {
      if (!delMut.ok) {
        showNotice('error', delMut.message || 'تعذر إلغاء الواصل في قاعدة البيانات');
        return;
      }
      if (delMut.json?.success && delMut.json.data) {
        setFuelData(delMut.json.data);
        showNotice('success', `🗑️ تم إلغاء الواصل واسترداد ${liters.toLocaleString('ar-LY')} لتر للعداد الوارد`);
        return;
      }
    }

    setFuelData((prev) => ({
      ...prev,
      main_balance: tx.station === 'المحطة الرئيسية' ? prev.main_balance + liters : prev.main_balance,
      sub_balance: tx.station === 'المحطة الفرعية' ? prev.sub_balance + liters : prev.sub_balance,
      total_consumed: Math.max(0, prev.total_consumed - liters),
      transactions: (prev.transactions || []).filter((t) => String(t.id) !== String(tx.id))
    }));
    showNotice('success', `🗑️ تم إلغاء الواصل واسترداد ${liters.toLocaleString('ar-LY')} لتر للعداد الوارد`);
  };

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    const normSearch = normalizeArabicText(searchTerm);
    return (fuelData.transactions || []).filter((tx) => {
      const matchSearch = !normSearch || (
        normalizeArabicText(tx.plate_number).includes(normSearch) ||
        normalizeArabicText(tx.driver_name).includes(normSearch) ||
        normalizeArabicText(tx.owner_name || '').includes(normSearch) ||
        normalizeArabicText(tx.department || '').includes(normSearch) ||
        normalizeArabicText(tx.vehicle_type).includes(normSearch) ||
        normalizeArabicText(tx.voucher_no).includes(normSearch) ||
        normalizeArabicText(tx.fuel_type).includes(normSearch)
      );

      const matchStation = filterStation === 'all' || tx.station === filterStation;

      if (!matchSearch || !matchStation) return false;

      if (filterDateRange === 'today') {
        const txDate = new Date(tx.date).toDateString();
        const today = new Date().toDateString();
        return txDate === today;
      }

      if (filterDateRange === 'week') {
        const txTime = new Date(tx.date).getTime();
        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        return txTime >= weekAgo;
      }

      return true;
    });
  }, [fuelData.transactions, searchTerm, filterStation, filterDateRange]);

  // Export to Excel (lazy loads xlsx library only when exporting)
  const handleExportExcel = async () => {
    if (!filteredTransactions || filteredTransactions.length === 0) {
      alert('لا توجد بيانات لتصديرها.');
      return;
    }

    const XLSX = await import('xlsx');

    const rows = filteredTransactions.map((tx, idx) => ({
      'م': idx + 1,
      'رقم الإذن': tx.voucher_no || `FUEL-${tx.id}`,
      'المحطة': tx.station,
      'رقم لوحة الآلية': tx.plate_number,
      'نوع وطراز الآلية': tx.vehicle_type,
      'الموديل': tx.model_year || '---',
      'رقم الهيكل (VIN)': tx.chassis_number || '---',
      'المالك / صاحب العهدة': tx.owner_name || tx.department || '---',
      'قائد المركبة المستلم': tx.driver_name,
      'نوع الوقود': tx.fuel_type || 'بنزين',
      'الكمية المصروفة (لتر)': tx.liters,
      'المتبقي بعد الخصم (لتر)': tx.balance_after ?? '---',
      'قراءة العداد (كم)': tx.odometer || '---',
      'نوع الصرف': tx.is_external ? 'استثنائي (خارجي)' : 'نظامي معتمد',
      'تاريخ وساعة الصرف': new Date(tx.date).toLocaleString('ar-LY')
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'سجل صرف المحروقات');
    XLSX.writeFile(wb, `سجل_محروقات_مديرية_أمن_أوباري_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  // Print Single Transaction Fuel Voucher (واصل صرف محروقات رسمي)
  const handlePrintVoucher = async (tx) => {
    const qrPayload = [
      'وزارة الداخلية - مديرية أمن أوباري',
      `رقم الواصل: ${tx.voucher_no || `FUEL-${tx.id}`}`,
      `رقم اللوحة: ${tx.plate_number || '---'}`,
      `المالك: ${tx.owner_name || tx.department || '---'}`,
      `قائد المركبة: ${tx.driver_name || '---'}`,
      `الكمية: ${tx.liters} لتر (${tx.fuel_type || 'بنزين'})`,
      `المحطة: ${tx.station}`
    ].join('\n');
    let qrDataUrl = '';
    try {
      const { default: QRCode } = await import('qrcode');
      qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 100, margin: 1 });
    } catch (_) {}

    const matchedVeh = registeredVehicles.find(v => String(v.plate_number || '').trim() === String(tx.plate_number || '').trim());
    const ownerDisplay = tx.owner_name || matchedVeh?.custodian_name || matchedVeh?.department || 'مديرية أمن أوباري';
    const deptDisplay = tx.department || matchedVeh?.department || '---';
    const chassisDisplay = tx.chassis_number || matchedVeh?.chassis_number || '---';
    const yearDisplay = tx.model_year || matchedVeh?.model_year || '---';

    const printHtml = `
      <div style="width: 100%; max-width: 680px; margin: 0 auto; font-family: 'Cairo', Arial, sans-serif; direction: rtl; color: #0f172a; padding: 18px; border: 2px solid #1e3a8a; border-radius: 12px;">
        <!-- الشريط الرسمي بألوان العلم الليبي -->
        <div style="height: 5px; width: 100%; display: flex; border-radius: 2px; overflow: hidden; margin-bottom: 12px;">
          <div style="flex: 1; background: #e11d48;"></div>
          <div style="flex: 2; background: #000000;"></div>
          <div style="flex: 1; background: #16a34a;"></div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; margin-bottom: 14px;">
          <tr>
            <td style="text-align: right; vertical-align: middle;">
              <div style="font-size: 14px; font-weight: 900; color: #1e3a8a;">دولة ليبيا • وزارة الداخلية</div>
              <div style="font-size: 13px; font-weight: 800; color: #0f172a;">مديرية أمن أوباري</div>
              <div style="font-size: 11px; font-weight: 700; color: #64748b;">قسم الآليات والمحروقات</div>
            </td>
            <td style="text-align: center; vertical-align: middle; width: 70px;">
              <img src="./moi-logo.png" alt="شعار الوزارة" style="width: 60px; height: 60px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="text-align: left; direction: ltr; vertical-align: middle;">
              <div style="font-size: 11px; font-weight: 800; color: #1e3a8a;">Ministry of Interior</div>
              <div style="font-size: 10px; font-weight: 700; color: #0f172a;">Ubari Security Directorate</div>
              <div style="font-size: 9px; color: #64748b;">Fuel Dispense Voucher</div>
            </td>
          </tr>
        </table>

        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
          <div>
            <h2 style="margin: 0; font-size: 17px; font-weight: 900; color: #1e3a8a;">
              واصل صرف محروقات رسمي (مركبة أمنية)
            </h2>
            <div style="font-size: 12px; font-weight: 800; color: #b45309; margin-top: 4px;">
              رقم الواصل المعتمد: <span style="font-family: monospace;">${tx.voucher_no || `FUEL-${tx.id}`}</span>
            </div>
          </div>
          ${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR" style="width: 68px; height: 68px; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px;" />` : ''}
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #cbd5e1; font-size: 12px; margin-bottom: 14px;">
          <tr style="background: #f8fafc;">
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569; width: 23%;">محطة الصرف:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #1e3a8a; width: 27%;">${tx.station}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569; width: 23%;">تاريخ وساعة الصرف:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #0f172a; width: 27%;">${new Date(tx.date).toLocaleString('ar-LY')}</td>
          </tr>
          <tr>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">رقم لوحة المركبة:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #0284c7; font-size: 15px;">${tx.plate_number}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">نوع وطراز المركبة:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #0f172a;">${tx.vehicle_type} ${yearDisplay !== '---' ? `(${yearDisplay})` : ''}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">رقم الهيكل (VIN):</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-family: monospace; font-weight: 800;">${chassisDisplay}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">الجهة / القسم التابع له:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #1e3a8a;">${deptDisplay}</td>
          </tr>
          <tr>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">مالك السيارة / العهدة:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #0f172a;">${ownerDisplay}</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">قائد المركبة المستلم:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #047857;">${tx.driver_name}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 9px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">الكمية المصروفة:</td>
            <td style="padding: 9px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #dc2626; font-size: 16px;">${tx.liters} لتر (${tx.fuel_type || 'بنزين'})</td>
            <td style="padding: 9px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">قراءة العداد (كم):</td>
            <td style="padding: 9px 10px; border: 1px solid #cbd5e1; font-weight: 800; font-family: monospace;">${tx.odometer ? `${tx.odometer} كم` : '---'}</td>
          </tr>
          ${(tx.balance_before || tx.balance_after !== undefined) ? `
          <tr>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">العداد الوارد قبل الخصم:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">${Number(tx.balance_before || 0).toLocaleString('ar-LY')} لتر</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 800; color: #475569;">المتبقي بعد الخصم:</td>
            <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #16a34a;">${Number(tx.balance_after || 0).toLocaleString('ar-LY')} لتر</td>
          </tr>` : ''}
        </table>

        <div style="margin-bottom: 18px; font-size: 11px; color: #1e40af; background: #eff6ff; padding: 8px 12px; border-radius: 6px; border: 1px solid #bfdbfe;">
          إقرار: تم صرف الكمية الموضحة أعلاه للمركبة الأمنية وخصمها من العداد الوارد، ويحظر استخدام المحروقات في غير المهام الرسمية.
        </div>

        <table style="width: 100%; border-collapse: collapse; text-align: center; font-size: 11.5px; margin-top: 10px;">
          <tr>
            <td style="width: 33%; vertical-align: top;">
              <div style="font-weight: 800; color: #1e3a8a; margin-bottom: 28px;">توقيع قائد المركبة المستلم</div>
              <div style="border-top: 1px dashed #94a3b8; padding-top: 4px; font-weight: 800;">${tx.driver_name}</div>
            </td>
            <td style="width: 34%; vertical-align: top;">
              <div style="font-weight: 800; color: #1e3a8a; margin-bottom: 28px;">أمين محطة المحروقات</div>
              <div style="border-top: 1px dashed #94a3b8; padding-top: 4px;">...........................</div>
            </td>
            <td style="width: 33%; vertical-align: top;">
              <div style="font-weight: 800; color: #1e3a8a; margin-bottom: 28px;">يعتمد / رئيس قسم الخدمات والمركبات</div>
              <div style="border-top: 1px dashed #94a3b8; padding-top: 4px; font-weight: 800;">عميد / حامد علي عبدالرحمن</div>
            </td>
          </tr>
        </table>
      </div>
    `;

    printDocumentInIframe(printHtml, `واصل_وقود_${tx.voucher_no || tx.plate_number}`);
  };

  // Print Complete Fuel Ledger Report (تقرير شامل)
  const handlePrintFuelReport = () => {
    const printHtml = `
      <div style="width: 100%; max-width: 760px; margin: 0 auto; font-family: 'Cairo', Arial, sans-serif; direction: rtl; color: #0f172a;">
        <!-- الشريط الرسمي بألوان العلم الليبي -->
        <div style="height: 5px; width: 100%; display: flex; border-radius: 2px; overflow: hidden; margin-bottom: 12px;">
          <div style="flex: 1; background: #e11d48;"></div>
          <div style="flex: 2; background: #000000;"></div>
          <div style="flex: 1; background: #16a34a;"></div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border-bottom: 2.5px solid #1e3a8a; padding-bottom: 8px; margin-bottom: 12px;">
          <tr>
            <td style="text-align: right; vertical-align: middle;">
              <div style="font-size: 15px; font-weight: 900; color: #1e3a8a;">دولة ليبيا • وزارة الداخلية</div>
              <div style="font-size: 13.5px; font-weight: 800; color: #0f172a;">مديرية أمن أوباري</div>
              <div style="font-size: 11px; font-weight: 700; color: #64748b;">لجنة إدارة ومتابعة المحروقات</div>
            </td>
            <td style="text-align: center; vertical-align: middle; width: 70px;">
              <img src="./moi-logo.png" alt="شعار الوزارة" style="width: 60px; height: 60px; object-fit: contain; margin: 0 auto; display: block;" />
            </td>
            <td style="text-align: left; direction: ltr; vertical-align: middle;">
              <div style="font-size: 11px; font-weight: 800; color: #1e3a8a;">Ministry of Interior</div>
              <div style="font-size: 10px; font-weight: 700; color: #0f172a;">Ubari Security Directorate</div>
              <div style="font-size: 9px; color: #64748b;">Fuel Logistics Report</div>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 14px;">
          <h2 style="margin: 0; font-size: 16px; font-weight: 900; color: #0f172a; text-decoration: underline;">
            تقرير الموقف اللوجستي لمخزون واستهلاك المحروقات
          </h2>
          <div style="font-size: 11px; color: #64748b; font-weight: 700; margin-top: 3px;">
            تاريخ وساعة التقرير: ${new Date().toLocaleString('ar-LY')}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #cbd5e1; font-size: 12px; margin-bottom: 16px;">
          <tr style="background: #f8fafc;">
            <td style="padding: 8px; border: 1px solid #cbd5e1; color: #64748b; width: 33%;">رصيد المحطة الرئيسية (لتر):</td>
            <td style="padding: 8px; border: 1px solid #cbd5e1; color: #64748b; width: 33%;">رصيد المحطة الفرعية (لتر):</td>
            <td style="padding: 8px; border: 1px solid #cbd5e1; color: #64748b; width: 33%;">إجمالي المنصرف التراكمي (لتر):</td>
          </tr>
          <tr>
            <td style="padding: 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #15803d; font-size: 16px;">${fuelData.main_balance.toLocaleString('ar-LY')} لتر</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #0284c7; font-size: 16px;">${fuelData.sub_balance.toLocaleString('ar-LY')} لتر</td>
            <td style="padding: 10px; border: 1px solid #cbd5e1; font-weight: 900; color: #dc2626; font-size: 16px;">${fuelData.total_consumed.toLocaleString('ar-LY')} لتر</td>
          </tr>
        </table>

        <h3 style="font-size: 12px; margin: 10px 0 6px 0; color: #1e3a8a;">أحدث عمليات صرف الوقود للمركبات:</h3>
        <table style="width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; font-size: 11px; margin-bottom: 16px;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff;">
              <th style="padding: 6px; border: 1px solid #cbd5e1;">رقم الإذن</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">المحطة</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">رقم اللوحة</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">الآلية والسائق</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">الكمية (لتر)</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">العداد</th>
              <th style="padding: 6px; border: 1px solid #cbd5e1;">تاريخ الصرف</th>
            </tr>
          </thead>
          <tbody>
            ${filteredTransactions.slice(0, 15).map((t, idx) => `
              <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-family: monospace; font-size: 10px;">${t.voucher_no || `FUEL-${t.id}`}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">${t.station}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: 900; color: #0284c7;">${t.plate_number}</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1;">${t.vehicle_type} (${t.driver_name})</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: 900; color: #dc2626;">${t.liters} لتر</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-family: monospace;">${t.odometer || '---'} كم</td>
                <td style="padding: 6px; border: 1px solid #cbd5e1; font-size: 10px;">${new Date(t.date).toLocaleString('ar-LY')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

      </div>
    `;

    printDocumentInIframe(printHtml, 'موقف محروقات مديرية أمن أوباري');
  };

  return (
    <div className="fuel-section-container" style={{ padding: '20px', direction: 'rtl', fontFamily: "'Cairo', sans-serif" }}>
      {/* Header */}
      <div
        className="module-view-header"
        style={{
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          background: '#ffffff',
          padding: '16px 20px',
          borderRadius: '14px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(217, 119, 6, 0.3)'
            }}
          >
            <Fuel size={24} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 900, color: '#0f172a' }}>
              محطة وقود المديرية (إدارة المحروقات)
            </h1>
            <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 700 }}>
              المتابعة الدقيقة لرصيد الخزانات، تسجيل وحذف شحنات الوقود، وصرف حصص الوقود لمركبات ودوريات المديرية
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={handleExportExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              borderRadius: '8px',
              border: '1px solid #86efac',
              background: '#f0fdf4',
              color: '#15803d',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            <FileSpreadsheet size={16} />
            <span>تصدير Excel</span>
          </button>

          <button
            onClick={handlePrintFuelReport}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              borderRadius: '8px',
              border: '1px solid #1e3a8a',
              background: '#1e3a8a',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(30, 58, 138, 0.25)'
            }}
          >
            <Printer size={16} />
            <span>طباعة الموقف اللوجستي (A4)</span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      {fuelNotice && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            fontWeight: 800,
            fontSize: '13px',
            background: fuelNotice.type === 'error' ? '#fef2f2' : '#f0fdf4',
            color: fuelNotice.type === 'error' ? '#991b1b' : '#166534',
            border: `1px solid ${fuelNotice.type === 'error' ? '#fca5a5' : '#86efac'}`
          }}
        >
          {fuelNotice.text}
        </div>
      )}

      {/* KPI Balances & Incoming Counter */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: '#ffffff', padding: '18px 20px', borderRadius: '14px', border: '1px solid #cbd5e1', borderTop: '5px solid #1e3a8a', boxShadow: '0 2px 6px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 800 }}>📥 إجمالي العداد الوارد (كلي)</span>
            <span style={{ fontSize: '11px', background: '#eff6ff', color: '#1e3a8a', padding: '2px 8px', borderRadius: '10px', fontWeight: 800 }}>{(fuelData.shipments || []).length} شحنة</span>
          </div>
          <div style={{ fontSize: '30px', fontWeight: 900, color: '#1e3a8a', marginTop: '6px' }}>
            {totalInboundLiters.toLocaleString('ar-LY')} <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>لتر</span>
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '18px 20px', borderRadius: '14px', border: '1px solid #cbd5e1', borderTop: '5px solid #16a34a', boxShadow: '0 2px 6px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 800 }}>⛽ المتبقي بالمحطة الرئيسية</span>
            <span style={{ fontSize: '11px', background: '#f0fdf4', color: '#16a34a', padding: '2px 8px', borderRadius: '10px', fontWeight: 800 }}>بعد الخصم</span>
          </div>
          <div style={{ fontSize: '30px', fontWeight: 900, color: '#16a34a', marginTop: '6px' }}>
            {fuelData.main_balance.toLocaleString('ar-LY')} <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>لتر</span>
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '18px 20px', borderRadius: '14px', border: '1px solid #cbd5e1', borderTop: '5px solid #0891b2', boxShadow: '0 2px 6px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 800 }}>⛽ المتبقي بالمحطة الفرعية</span>
            <span style={{ fontSize: '11px', background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '10px', fontWeight: 800 }}>بعد الخصم</span>
          </div>
          <div style={{ fontSize: '30px', fontWeight: 900, color: '#0891b2', marginTop: '6px' }}>
            {fuelData.sub_balance.toLocaleString('ar-LY')} <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>لتر</span>
          </div>
        </div>

        <div style={{ background: '#ffffff', padding: '18px 20px', borderRadius: '14px', border: '1px solid #cbd5e1', borderTop: '5px solid #dc2626', boxShadow: '0 2px 6px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12.5px', color: '#64748b', fontWeight: 800 }}>📤 المخصوم / المنصرف التراكمي</span>
            <span style={{ fontSize: '11px', background: '#fef2f2', color: '#b91c1c', padding: '2px 8px', borderRadius: '10px', fontWeight: 800 }}>{(fuelData.transactions || []).length} واصل</span>
          </div>
          <div style={{ fontSize: '30px', fontWeight: 900, color: '#dc2626', marginTop: '6px' }}>
            {fuelData.total_consumed.toLocaleString('ar-LY')} <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>لتر</span>
          </div>
        </div>
      </div>

      {/* Two Operation Boxes: 1. Inbound Shipment, 2. Dispense Fuel */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        
        {/* Box 1: Inbound Shipment */}
        <div style={{ background: '#ffffff', padding: '22px', borderRadius: '14px', border: '1.5px solid #cbd5e1', borderRight: '5px solid #1e3a8a', boxShadow: '0 4px 15px rgba(0,0,0,0.04)' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 900, color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Truck size={18} />
            <span>تسجيل شحنة محروقات واردة (إضافة رصيد)</span>
          </h3>

          <form onSubmit={handleAddShipment} style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12.5px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>تفريغ الشحنة في:</label>
                <select
                  value={shipmentForm.station}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, station: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1.5px solid #1e3a8a', fontWeight: 900, color: '#1e3a8a' }}
                >
                  <option value="المحطة الرئيسية">المحطة الرئيسية</option>
                  <option value="المحطة الفرعية">المحطة الفرعية</option>
                </select>
              </div>

              <div>
                <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>نوع المحروقات:</label>
                <select
                  value={shipmentForm.fuel_type}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, fuel_type: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 800 }}
                >
                  <option value="بنزين 95 ممتاز">بنزين 95 ممتاز</option>
                  <option value="ديزل سولار">ديزل سولار</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>الكمية الواردة باللتر:</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={shipmentForm.quantity}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, quantity: e.target.value })}
                  placeholder="أدخل الكمية باللتر"
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '15px', fontWeight: 900, color: '#1e3a8a', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>تاريخ الشحنة:</label>
                <input
                  type="date"
                  required
                  value={shipmentForm.date}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, date: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>المصدر أو رقم الإيصال / الشحنة:</label>
              <input
                type="text"
                value={shipmentForm.supplier}
                onChange={(e) => setShipmentForm({ ...shipmentForm, supplier: e.target.value })}
                placeholder="مثال: مستودع سبها النفطي / إيصال رقم..."
                style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>

            <button
              type="submit"
              style={{ marginTop: '8px', padding: '11px', borderRadius: '8px', background: '#1e3a8a', color: '#ffffff', border: 'none', fontWeight: 900, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Plus size={16} />
              <span>إيداع الشحنة في خزان المحطة</span>
            </button>
          </form>
        </div>

        {/* Box 2: Dispense Fuel */}
        <div style={{ background: '#ffffff', padding: '22px', borderRadius: '14px', border: '1.5px solid #cbd5e1', borderRight: '5px solid #dc2626', boxShadow: '0 4px 15px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Fuel size={18} />
              <span>صرف وقود للمركبات والآليات</span>
            </h3>

            <label style={{ background: '#fef2f2', color: '#dc2626', padding: '4px 10px', borderRadius: '6px', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="checkbox"
                checked={dispenseForm.is_external}
                onChange={(e) => setDispenseForm({ ...dispenseForm, is_external: e.target.checked })}
              />
              <span>صرف استثنائي (آلية خارجية)</span>
            </label>
          </div>

          <form onSubmit={handleDispense} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '12px' }}>
            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                جلب سيارة من قسم السيارات ({registeredVehicles.length} آلية):
              </label>
              <select
                value={dispenseForm.selected_vehicle_id}
                onChange={handleSelectRegisteredVehicle}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1.5px solid #1e3a8a', fontWeight: 800, color: '#0f172a', background: '#f8fafc' }}
              >
                <option value="">-- اختر آلية من قسم السيارات لجلب رقمها ومالكها تلقائياً --</option>
                {registeredVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    لوحة {v.plate_number} • {v.vehicle_type} — {v.custodian_name || v.department || 'المديرية'}
                  </option>
                ))}
              </select>
            </div>

            {matchedSelectedVehicle && (
              <div style={{
                gridColumn: 'span 2',
                background: '#eff6ff',
                border: '1.5px solid #93c5fd',
                borderRadius: '10px',
                padding: '10px 12px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: '6px',
                fontSize: '11.5px'
              }}>
                <div>
                  <span style={{ color: '#475569', fontWeight: 700 }}>رقم اللوحة: </span>
                  <strong style={{ color: '#0284c7', fontSize: '13px' }}>{matchedSelectedVehicle.plate_number}</strong>
                </div>
                <div>
                  <span style={{ color: '#475569', fontWeight: 700 }}>السيارة: </span>
                  <strong style={{ color: '#0f172a' }}>{matchedSelectedVehicle.vehicle_type} ({matchedSelectedVehicle.model_year || '—'})</strong>
                </div>
                <div>
                  <span style={{ color: '#475569', fontWeight: 700 }}>مالك العهدة / الجهة: </span>
                  <strong style={{ color: '#1e3a8a' }}>{matchedSelectedVehicle.custodian_name || matchedSelectedVehicle.department}</strong>
                </div>
                <div>
                  <span style={{ color: '#475569', fontWeight: 700 }}>رقم الهيكل: </span>
                  <strong style={{ fontFamily: 'monospace', color: '#334155' }}>{matchedSelectedVehicle.chassis_number || '—'}</strong>
                </div>
              </div>
            )}

            <div>
              <label style={{ fontWeight: 800, color: '#64748b', display: 'block', marginBottom: '4px' }}>الخصم من محطة (العداد الوارد):</label>
              <select
                value={dispenseForm.station}
                onChange={(e) => setDispenseForm({ ...dispenseForm, station: e.target.value })}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1.5px solid #dc2626', fontWeight: 800, color: '#dc2626' }}
              >
                <option value="المحطة الرئيسية">المحطة الرئيسية ({fuelData.main_balance.toLocaleString('ar-LY')} لتر)</option>
                <option value="المحطة الفرعية">المحطة الفرعية ({fuelData.sub_balance.toLocaleString('ar-LY')} لتر)</option>
              </select>
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>نوع الوقود:</label>
              <select
                value={dispenseForm.fuel_type}
                onChange={(e) => setDispenseForm({ ...dispenseForm, fuel_type: e.target.value })}
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 800 }}
              >
                <option value="بنزين">بنزين</option>
                <option value="ديزل">ديزل</option>
              </select>
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>رقم لوحة الآلية (يكتمل تلقائياً):</label>
              <input
                type="text"
                list="fuel-vehicles-plates-list"
                required
                value={dispenseForm.plate_number}
                onChange={(e) => handlePlateNumberChange(e.target.value)}
                placeholder="اكتب رقم اللوحة مثل 31680..."
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1.5px solid #0284c7', fontWeight: 900, boxSizing: 'border-box' }}
              />
              <datalist id="fuel-vehicles-plates-list">
                {registeredVehicles.map((v) => (
                  <option key={v.id} value={v.plate_number}>
                    {v.vehicle_type} — {v.custodian_name || v.department}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>نوع وطراز الآلية:</label>
              <input
                type="text"
                value={dispenseForm.vehicle_type}
                onChange={(e) => setDispenseForm({ ...dispenseForm, vehicle_type: e.target.value })}
                placeholder="مثال: تويوتا مزدوجة رباعية / هونداي ستار قيزر"
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>المالك / صاحب العهدة:</label>
              <input
                type="text"
                value={dispenseForm.owner_name}
                onChange={(e) => setDispenseForm({ ...dispenseForm, owner_name: e.target.value })}
                placeholder="اسم مالك العهدة أو الجهة..."
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, boxSizing: 'border-box', background: '#f8fafc' }}
              />
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>قائد المركبة المستلم للوقود:</label>
              <ForceNameAutocomplete
                value={dispenseForm.driver_name}
                onChange={(val) => setDispenseForm({ ...dispenseForm, driver_name: val })}
                onSelect={(m) => setDispenseForm({ ...dispenseForm, driver_name: `${m.type || ''} / ${m.name}`.replace(/^ \/ /, '') })}
                forceMembers={forceMembers}
                placeholder="اسم قائد المركبة أو اختر من القوة..."
              />
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#334155', display: 'block', marginBottom: '4px' }}>قراءة العداد الحالية (كم):</label>
              <input
                type="number"
                value={dispenseForm.odometer}
                onChange={(e) => setDispenseForm({ ...dispenseForm, odometer: e.target.value })}
                placeholder="كيلومتر العداد..."
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ fontWeight: 800, color: '#dc2626', display: 'block', marginBottom: '4px' }}>الكمية المصروفة (لتر):</label>
              <input
                type="number"
                required
                min="1"
                max="1000"
                value={dispenseForm.liters}
                onChange={(e) => setDispenseForm({ ...dispenseForm, liters: e.target.value })}
                placeholder="مثال: 60"
                style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1.5px solid #dc2626', fontSize: '15px', fontWeight: 900, color: '#dc2626', boxSizing: 'border-box' }}
              />
            </div>

            {(() => {
              const curBal = dispenseForm.station === 'المحطة الفرعية' ? fuelData.sub_balance : fuelData.main_balance;
              const reqLiters = Number(dispenseForm.liters) || 0;
              const afterBal = curBal - reqLiters;
              const isInsufficient = reqLiters > curBal;
              return (
                <div style={{
                  gridColumn: 'span 2',
                  background: isInsufficient ? '#fef2f2' : '#f0fdf4',
                  border: `1px solid ${isInsufficient ? '#fca5a5' : '#86efac'}`,
                  borderRadius: '8px',
                  padding: '8px 12px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  color: isInsufficient ? '#991b1b' : '#166534',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <span>العداد الوارد المتاح ({dispenseForm.station}): {curBal.toLocaleString('ar-LY')} لتر</span>
                  <span>الخصم: {reqLiters.toLocaleString('ar-LY')} لتر</span>
                  <span>المتبقي بعد الخصم: {Math.max(0, afterBal).toLocaleString('ar-LY')} لتر {isInsufficient ? '⚠️ الرصيد لا يكفي' : ''}</span>
                </div>
              );
            })()}

            <button
              type="submit"
              style={{ gridColumn: 'span 2', marginTop: '4px', padding: '11px', borderRadius: '8px', background: '#dc2626', color: '#ffffff', border: 'none', fontWeight: 900, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <FileText size={16} />
              <span>صرف اللترات من العداد الوارد وإنشاء الواصل الرسمي</span>
            </button>
          </form>
        </div>

      </div>

      {/* Shipments History Table (سجل الشحنات الواردة وإمكانية الحذف) */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1.5px solid #cbd5e1', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.04)', marginBottom: '24px' }}>
        <div style={{ padding: '14px 18px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#1e3a8a' }}>سجل الشحنات الواردة للمحطات</h3>
            <span style={{ fontSize: '11.5px', color: '#64748b' }}>إجمالي الشحنات المسجلة: {(fuelData.shipments || []).length} شحنة</span>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
            <thead>
              <tr style={{ background: '#0f172a', color: '#ffffff' }}>
                <th style={{ padding: '10px 14px' }}>#</th>
                <th style={{ padding: '10px 14px' }}>المحطة</th>
                <th style={{ padding: '10px 14px' }}>نوع المحروقات</th>
                <th style={{ padding: '10px 14px' }}>الكمية الواردة (لتر)</th>
                <th style={{ padding: '10px 14px' }}>المصدر / رقم الإيصال</th>
                <th style={{ padding: '10px 14px' }}>تاريخ الشحنة</th>
                <th style={{ padding: '10px 14px', textAlign: 'center' }}>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {(!fuelData.shipments || fuelData.shipments.length === 0) ? (
                <tr>
                  <td colSpan={7} style={{ padding: '26px', textAlign: 'center', color: '#64748b' }}>
                    لا توجد شحنات وقود مسجلة بعد — أضف شحنة جديدة من النموذج أعلاه
                  </td>
                </tr>
              ) : (
                fuelData.shipments.map((s, idx) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontWeight: 800, color: '#64748b' }}>#{idx + 1}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 900, color: '#1e3a8a' }}>{s.station}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 700 }}>{s.fuel_type}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 900, color: '#16a34a' }}>{Number(s.quantity || 0).toLocaleString('ar-LY')} لتر</td>
                    <td style={{ padding: '10px 14px', color: '#334155', fontWeight: 700 }}>{s.supplier || '---'}</td>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#475569' }}>{s.date || '---'}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteShipment(s)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          background: '#fef2f2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                        title="حذف هذه الشحنة وخصم كميتها من الرصيد"
                      >
                        <Trash2 size={13} />
                        <span>حذف الشحنة</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transactions History Table */}
      <div style={{ background: '#ffffff', borderRadius: '14px', border: '1.5px solid #cbd5e1', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.04)' }}>
        <div style={{ padding: '14px 18px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 900, color: '#0f172a' }}>سجل عمليات صرف المحروقات</h3>
            <span style={{ fontSize: '11.5px', color: '#64748b' }}>إجمالي الحركات المعروضة: {filteredTransactions.length} حركة</span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث برقم اللوحة، السائق أو الإذن..."
                style={{ padding: '7px 12px', paddingLeft: '30px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', width: '220px' }}
              />
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            </div>

            <select
              value={filterStation}
              onChange={(e) => setFilterStation(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 800 }}
            >
              <option value="all">كافة المحطات</option>
              <option value="المحطة الرئيسية">المحطة الرئيسية</option>
              <option value="المحطة الفرعية">المحطة الفرعية</option>
            </select>

            <select
              value={filterDateRange}
              onChange={(e) => setFilterDateRange(e.target.value)}
              style={{ padding: '7px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: 800 }}
            >
              <option value="all">كافة التواريخ</option>
              <option value="today">اليوم فقط</option>
              <option value="week">آخر 7 أيام</option>
            </select>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
            <thead>
              <tr style={{ background: '#1e3a8a', color: '#ffffff' }}>
                <th style={{ padding: '10px 14px' }}>رقم الواصل</th>
                <th style={{ padding: '10px 14px' }}>المحطة</th>
                <th style={{ padding: '10px 14px' }}>رقم اللوحة</th>
                <th style={{ padding: '10px 14px' }}>نوع وطراز المركبة</th>
                <th style={{ padding: '10px 14px' }}>المالك / العهدة</th>
                <th style={{ padding: '10px 14px' }}>قائد المركبة</th>
                <th style={{ padding: '10px 14px' }}>نوع الوقود</th>
                <th style={{ padding: '10px 14px' }}>المصروف</th>
                <th style={{ padding: '10px 14px' }}>المتبقي بالعداد</th>
                <th style={{ padding: '10px 14px' }}>قراءة العداد</th>
                <th style={{ padding: '10px 14px' }}>التاريخ والساعة</th>
                <th style={{ padding: '10px 14px' }}>نوع الصرف</th>
                <th style={{ padding: '10px 14px', textAlign: 'center' }}>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                    لا توجد حركات صرف مسجلة مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} style={{ borderBottom: '1px solid #e2e8f0', transition: 'background 0.2s' }}>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontWeight: 800, color: '#1e3a8a' }}>
                      {tx.voucher_no || `FUEL-${tx.id}`}
                    </td>
                    <td style={{ padding: '10px 14px', fontWeight: 800, color: '#475569' }}>{tx.station}</td>
                    <td style={{ padding: '10px 14px', fontWeight: 900, color: '#0284c7' }}>{tx.plate_number}</td>
                    <td style={{ padding: '10px 14px' }}>{tx.vehicle_type}</td>
                    <td style={{ padding: '10px 14px', color: '#1e3a8a', fontWeight: 700 }}>{tx.owner_name || tx.department || '—'}</td>
                    <td style={{ padding: '10px 14px', color: '#334155', fontWeight: 700 }}>{tx.driver_name}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontSize: '11px', padding: '2px 7px', borderRadius: '4px', background: tx.fuel_type === 'ديزل' ? '#fef3c7' : '#ecfdf5', color: tx.fuel_type === 'ديزل' ? '#92400e' : '#065f46', fontWeight: 800 }}>
                        {tx.fuel_type || 'بنزين'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', fontWeight: 900, color: '#dc2626' }}>{tx.liters} لتر</td>
                    <td style={{ padding: '10px 14px', fontWeight: 800, color: '#16a34a' }}>
                      {tx.balance_after !== undefined && tx.balance_after !== null ? `${Number(tx.balance_after).toLocaleString('ar-LY')} لتر` : '—'}
                    </td>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace' }}>{tx.odometer ? `${tx.odometer} كم` : '---'}</td>
                    <td style={{ padding: '10px 14px', fontSize: '11px', color: '#64748b' }}>{new Date(tx.date).toLocaleString('ar-LY')}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <span style={{ fontSize: '10.5px', padding: '2px 8px', borderRadius: '10px', fontWeight: 800, background: tx.is_external ? '#fffbeb' : '#f0fdf4', color: tx.is_external ? '#b45309' : '#16a34a', border: `1px solid ${tx.is_external ? '#fde68a' : '#bbf7d0'}` }}>
                        {tx.is_external ? 'استثنائي (خارجي)' : 'نظامي معتمد'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setVoucherModalTx(tx)}
                          style={{
                            padding: '5px 9px',
                            borderRadius: '6px',
                            background: '#f8fafc',
                            color: '#1e3a8a',
                            border: '1px solid #cbd5e1',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          title="معاينة الواصل الرسمي"
                        >
                          <Eye size={13} />
                          <span>الواصل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintVoucher(tx)}
                          style={{
                            padding: '5px 9px',
                            borderRadius: '6px',
                            background: '#eff6ff',
                            color: '#1e3a8a',
                            border: '1px solid #bfdbfe',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          title="طباعة واصل الصرف"
                        >
                          <Printer size={13} />
                          <span>طباعة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTransaction(tx)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '6px',
                            background: '#fef2f2',
                            color: '#dc2626',
                            border: '1px solid #fecaca',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center'
                          }}
                          title="إلغاء الواصل واسترداد اللترات للعداد"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Official Fuel Voucher Preview Modal */}
      {voucherModalTx && (
        <div
          onClick={() => setVoucherModalTx(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              border: '2px solid #1e3a8a',
              boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
              padding: '20px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1e3a8a', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src="./moi-logo.png" alt="شعار الوزارة" style={{ width: '48px', height: '48px', objectFit: 'contain' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 900, color: '#1e3a8a' }}>
                    واصل صرف محروقات رسمي ({voucherModalTx.voucher_no || `FUEL-${voucherModalTx.id}`})
                  </h3>
                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 700 }}>
                    دولة ليبيا • وزارة الداخلية • مديرية أمن أوباري
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {voucherQrUrl && <img src={voucherQrUrl} alt="QR" style={{ width: '56px', height: '56px', border: '1px solid #cbd5e1', borderRadius: '6px' }} />}
                <button
                  type="button"
                  onClick={() => setVoucherModalTx(null)}
                  style={{ background: '#f1f5f9', border: 'none', width: '34px', height: '34px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '13px', background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #cbd5e1', marginBottom: '14px' }}>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>رقم لوحة المركبة: </span><strong style={{ color: '#0284c7', fontSize: '15px' }}>{voucherModalTx.plate_number}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>نوع وطراز المركبة: </span><strong>{voucherModalTx.vehicle_type} {voucherModalTx.model_year ? `(${voucherModalTx.model_year})` : ''}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>رقم الهيكل (VIN): </span><strong style={{ fontFamily: 'monospace' }}>{voucherModalTx.chassis_number || '—'}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>الجهة / القسم: </span><strong style={{ color: '#1e3a8a' }}>{voucherModalTx.department || '—'}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>المالك / صاحب العهدة: </span><strong style={{ color: '#0f172a' }}>{voucherModalTx.owner_name || voucherModalTx.department || '—'}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>قائد المركبة المستلم: </span><strong style={{ color: '#047857' }}>{voucherModalTx.driver_name}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>المحطة: </span><strong style={{ color: '#1e3a8a' }}>{voucherModalTx.station}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>تاريخ الصرف: </span><strong>{new Date(voucherModalTx.date).toLocaleString('ar-LY')}</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>الكمية المصروفة: </span><strong style={{ color: '#dc2626', fontSize: '16px' }}>{voucherModalTx.liters} لتر ({voucherModalTx.fuel_type || 'بنزين'})</strong></div>
              <div><span style={{ color: '#64748b', fontWeight: 700 }}>قراءة العداد: </span><strong style={{ fontFamily: 'monospace' }}>{voucherModalTx.odometer ? `${voucherModalTx.odometer} كم` : '---'}</strong></div>
              {voucherModalTx.balance_after !== undefined && (
                <>
                  <div><span style={{ color: '#64748b', fontWeight: 700 }}>العداد الوارد قبل الخصم: </span><strong>{Number(voucherModalTx.balance_before || 0).toLocaleString('ar-LY')} لتر</strong></div>
                  <div><span style={{ color: '#64748b', fontWeight: 700 }}>المتبقي بالعداد بعد الخصم: </span><strong style={{ color: '#16a34a' }}>{Number(voucherModalTx.balance_after || 0).toLocaleString('ar-LY')} لتر</strong></div>
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => handlePrintVoucher(voucherModalTx)}
                style={{ padding: '10px 20px', borderRadius: '8px', background: '#1e3a8a', color: '#ffffff', border: 'none', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Printer size={16} />
                <span>طباعة الواصل الرسمي (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => setVoucherModalTx(null)}
                style={{ padding: '10px 18px', borderRadius: '8px', background: '#e2e8f0', color: '#334155', border: 'none', fontWeight: 800, cursor: 'pointer' }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
