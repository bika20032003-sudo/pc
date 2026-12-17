import { getDb } from '../config/db.js';
import { sendServerError, syncJsonPaths, writeAuditLog, logActorChange, parseBoundedFloat } from '../utils/controllerUtils.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FUEL_JSON_PATHS = [
  path.resolve(__dirname, '../data/fuel_data.json'),
  path.resolve(__dirname, '../../../client/src/data/fuel_data.json')
];

async function buildFuelSnapshot(db) {
  const tank = await db.get('SELECT * FROM fuel_tanks WHERE id = 1');
  const shipments = await db.all('SELECT * FROM fuel_shipments ORDER BY id DESC');
  const transactions = await db.all('SELECT * FROM fuel_transactions ORDER BY id DESC');
  const totalInbound = shipments.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
  const mainInbound = shipments
    .filter(s => s.station !== 'المحطة الفرعية')
    .reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
  const subInbound = shipments
    .filter(s => s.station === 'المحطة الفرعية')
    .reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);

  return {
    main_balance: tank ? Number(tank.main_balance) : 0,
    sub_balance: tank ? Number(tank.sub_balance) : 0,
    total_consumed: tank ? Number(tank.total_consumed) : 0,
    total_inbound: totalInbound,
    main_inbound: mainInbound,
    sub_inbound: subInbound,
    shipments,
    transactions: transactions.map(t => ({ ...t, is_external: Boolean(t.is_external) }))
  };
}

async function syncFuelJson(db) {
  try {
    const snapshot = await buildFuelSnapshot(db);
    syncJsonPaths(FUEL_JSON_PATHS, snapshot);
  } catch (err) {
    console.warn('Sync fuel JSON error:', err.message);
  }
}

export async function getFuelState(req, res) {
  try {
    const { db } = getDb();
    const snapshot = await buildFuelSnapshot(db);
    return res.status(200).json({ success: true, data: snapshot });
  } catch (error) {
    return sendServerError(res, error, 'Error fetching fuel state', 'تعذر جلب بيانات الوقود والمحروقات');
  }
}

export async function addFuelShipment(req, res) {
  const { db } = getDb();
  try {
    const { station = 'المحطة الرئيسية', fuel_type = 'بنزين 95 ممتاز', quantity, supplier, date } = req.body;
    const qtyCheck = parseBoundedFloat(quantity, 0.01, 1000000, null, 'يرجى إدخال كمية شحنة صحيحة بين 0.01 و 1,000,000 لتر');
    if (!qtyCheck.ok || qtyCheck.value === null) {
      return res.status(400).json({ success: false, message: qtyCheck.message || 'يرجى إدخال كمية شحنة صحيحة باللتر' });
    }
    const qty = qtyCheck.value;

    const validStation = station === 'المحطة الفرعية' ? 'المحطة الفرعية' : 'المحطة الرئيسية';
    const col = validStation === 'المحطة الفرعية' ? 'sub_balance' : 'main_balance';
    const shipDate = date && String(date).trim() ? String(date).trim() : new Date().toISOString().slice(0, 10);
    const cleanSupplier = supplier && String(supplier).trim() ? String(supplier).trim() : 'شحنة وقود واردة';

    await db.run('BEGIN TRANSACTION;');
    const result = await db.run(
      'INSERT INTO fuel_shipments (station, fuel_type, quantity, supplier, date) VALUES (?, ?, ?, ?, ?)',
      [validStation, fuel_type, qty, cleanSupplier, shipDate]
    );
    await db.run(
      `UPDATE fuel_tanks SET ${col} = ${col} + ?, updated_at = datetime('now', 'localtime') WHERE id = 1`,
      [qty]
    );
    await db.run('COMMIT;');

    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'إضافة شحنة وقود',
      ipAddress: req.ip,
      details: `${validStation}: ${qty} لتر (${fuel_type}) - ${cleanSupplier}`
    });

    await syncFuelJson(db);
    const snapshot = await buildFuelSnapshot(db);
    const created = await db.get('SELECT * FROM fuel_shipments WHERE id = ?', [result.lastID]);
    return res.status(201).json({ success: true, shipment: created, data: snapshot });
  } catch (error) {
    await db.run('ROLLBACK;').catch(() => {});
    return sendServerError(res, error, 'Error adding fuel shipment', 'تعذر تسجيل الشحنة في قاعدة البيانات');
  }
}

export async function deleteFuelShipment(req, res) {
  const { db } = getDb();
  try {
    const shipmentId = Number(req.params.id);
    if (!shipmentId) {
      return res.status(400).json({ success: false, message: 'معرف الشحنة غير صالح' });
    }

    await db.run('BEGIN TRANSACTION;');
    const shipment = await db.get('SELECT * FROM fuel_shipments WHERE id = ?', [shipmentId]);
    if (!shipment) {
      await db.run('ROLLBACK;');
      return res.status(404).json({ success: false, message: 'الشحنة المطلوبة غير موجودة' });
    }

    const isSub = shipment.station === 'المحطة الفرعية';
    const col = isSub ? 'sub_balance' : 'main_balance';
    const qty = Number(shipment.quantity) || 0;
    const tank = await db.get('SELECT * FROM fuel_tanks WHERE id = 1');
    const available = isSub ? Number(tank?.sub_balance || 0) : Number(tank?.main_balance || 0);

    if (available < qty) {
      await db.run('ROLLBACK;');
      return res.status(400).json({
        success: false,
        message: `لا يمكن حذف الشحنة لأن الرصيد الحالي في ${shipment.station} (${available.toLocaleString('ar-LY')} لتر) أقل من كمية الشحنة (${qty.toLocaleString('ar-LY')} لتر) بسبب عمليات صرف سابقة`
      });
    }

    await db.run('DELETE FROM fuel_shipments WHERE id = ?', [shipmentId]);
    await db.run(
      `UPDATE fuel_tanks SET ${col} = MAX(0, ${col} - ?), updated_at = datetime('now', 'localtime') WHERE id = 1`,
      [qty]
    );
    await db.run('COMMIT;');

    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'حذف شحنة وقود',
      ipAddress: req.ip,
      details: `حذف الشحنة #${shipmentId} (${shipment.station}: ${qty} لتر - ${shipment.supplier || ''})`
    });

    await syncFuelJson(db);
    const snapshot = await buildFuelSnapshot(db);
    return res.status(200).json({
      success: true,
      message: 'تم حذف الشحنة وتحديث رصيد المحطة بنجاح',
      data: snapshot
    });
  } catch (error) {
    await db.run('ROLLBACK;').catch(() => {});
    return sendServerError(res, error, 'Error deleting fuel shipment', 'تعذر حذف شحنة الوقود');
  }
}

export async function dispenseFuel(req, res) {
  const { db } = getDb();
  try {
    const {
      station = 'المحطة الرئيسية',
      vehicle_id,
      plate_number,
      driver_name,
      owner_name,
      department,
      vehicle_type,
      chassis_number,
      model_year,
      fuel_type = 'بنزين',
      liters,
      odometer = 0,
      is_external = false,
      notes = ''
    } = req.body;

    const amountCheck = parseBoundedFloat(liters, 0.01, 50000, null, 'كمية الوقود المنصرفة يجب أن تكون بين 0.01 و 50,000 لتر');
    if (!amountCheck.ok || amountCheck.value === null) {
      return res.status(400).json({ success: false, message: amountCheck.message || 'يرجى تحديد كمية الوقود المنصرفة باللتر' });
    }
    const amount = amountCheck.value;

    const odoCheck = parseBoundedFloat(odometer, 0, 10000000, 0, 'قراءة العداد يجب أن تكون رقماً غير سالب لا يتجاوز 10,000,000');
    if (!odoCheck.ok) {
      return res.status(400).json({ success: false, message: odoCheck.message });
    }
    const cleanOdometer = odoCheck.value;
    const validStation = station === 'المحطة الفرعية' ? 'المحطة الفرعية' : 'المحطة الرئيسية';

    // جلب بيانات المركبة ومالكها تلقائياً من جدول السيارات إذا توفرت
    let matchedVehicle = null;
    if (vehicle_id) {
      matchedVehicle = await db.get('SELECT * FROM vehicles WHERE id = ?', [Number(vehicle_id)]);
    } else if (plate_number && String(plate_number).trim()) {
      matchedVehicle = await db.get('SELECT * FROM vehicles WHERE TRIM(plate_number) = ?', [String(plate_number).trim()]);
    }

    const finalPlate = (plate_number && String(plate_number).trim()) || matchedVehicle?.plate_number || 'بدون لوحة';
    const finalType = (vehicle_type && String(vehicle_type).trim()) || matchedVehicle?.vehicle_type || 'مركبة أمنية';
    const finalOwner = (owner_name && String(owner_name).trim()) || matchedVehicle?.custodian_name || matchedVehicle?.department || '';
    const finalDept = (department && String(department).trim()) || matchedVehicle?.department || '';
    const finalChassis = (chassis_number && String(chassis_number).trim()) || matchedVehicle?.chassis_number || '';
    const finalYear = (model_year && String(model_year).trim()) || matchedVehicle?.model_year || '';
    const finalDriver = (driver_name && String(driver_name).trim()) || finalOwner || 'قائد المركبة';
    const finalFuel = fuel_type || matchedVehicle?.fuel_type || 'بنزين';

    await db.run('BEGIN TRANSACTION;');
    const tank = await db.get('SELECT * FROM fuel_tanks WHERE id = 1');
    const isSub = validStation === 'المحطة الفرعية';
    const available = isSub ? Number(tank?.sub_balance || 0) : Number(tank?.main_balance || 0);

    if (amount > available) {
      await db.run('ROLLBACK;');
      return res.status(400).json({
        success: false,
        message: `الرصيد المتاح في ${validStation} (${available.toLocaleString('ar-LY')} لتر) لا يكفي لصرف ${amount} لتر`
      });
    }

    const balanceBefore = available;
    const balanceAfter = Math.max(0, available - amount);

    const col = isSub ? 'sub_balance' : 'main_balance';
    const maxRow = await db.get('SELECT MAX(id) as maxId FROM fuel_transactions');
    const seq = (maxRow?.maxId || 0) + 1;
    const voucherNo = `FUEL-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
    const txDate = new Date().toISOString();

    const result = await db.run(
      `INSERT INTO fuel_transactions (
        voucher_no, station, plate_number, driver_name, owner_name, department,
        vehicle_type, chassis_number, model_year, fuel_type, liters, odometer,
        balance_before, balance_after, date, is_external, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        voucherNo,
        validStation,
        finalPlate,
        finalDriver,
        finalOwner,
        finalDept,
        finalType,
        finalChassis,
        finalYear,
        finalFuel,
        amount,
        cleanOdometer,
        balanceBefore,
        balanceAfter,
        txDate,
        is_external ? 1 : 0,
        notes || ''
      ]
    );

    await db.run(
      `UPDATE fuel_tanks SET ${col} = ${col} - ?, total_consumed = total_consumed + ?, updated_at = datetime('now', 'localtime') WHERE id = 1`,
      [amount, amount]
    );
    await db.run('COMMIT;');

    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'صرف وقود وإصدار واصل',
      ipAddress: req.ip,
      details: `${voucherNo} | لوحة ${finalPlate} (${finalDriver}) | ${amount} لتر من ${validStation} (المتبقي: ${balanceAfter} لتر)`
    });
    await logActorChange(db, req, 'إصدار واصل صرف وقود', `${voucherNo} - لوحة ${finalPlate} (${amount} لتر)`);

    await syncFuelJson(db);
    const snapshot = await buildFuelSnapshot(db);
    const created = await db.get('SELECT * FROM fuel_transactions WHERE id = ?', [result.lastID]);
    return res.status(201).json({
      success: true,
      transaction: { ...created, is_external: Boolean(created?.is_external) },
      data: snapshot
    });
  } catch (error) {
    await db.run('ROLLBACK;').catch(() => {});
    return sendServerError(res, error, 'Error dispensing fuel', 'تعذر تسجيل عملية صرف الوقود');
  }
}

export async function deleteFuelTransaction(req, res) {
  const { db } = getDb();
  try {
    const txId = Number(req.params.id);
    if (!txId) {
      return res.status(400).json({ success: false, message: 'معرف الواصل غير صالح' });
    }

    await db.run('BEGIN TRANSACTION;');
    const tx = await db.get('SELECT * FROM fuel_transactions WHERE id = ?', [txId]);
    if (!tx) {
      await db.run('ROLLBACK;');
      return res.status(404).json({ success: false, message: 'واصل الصرف المطلوب غير موجود' });
    }

    const isSub = tx.station === 'المحطة الفرعية';
    const col = isSub ? 'sub_balance' : 'main_balance';
    const liters = Number(tx.liters) || 0;

    await db.run('DELETE FROM fuel_transactions WHERE id = ?', [txId]);
    await db.run(
      `UPDATE fuel_tanks SET ${col} = ${col} + ?, total_consumed = MAX(0, total_consumed - ?), updated_at = datetime('now', 'localtime') WHERE id = 1`,
      [liters, liters]
    );
    await db.run('COMMIT;');

    await writeAuditLog(db, {
      userId: req.user?.id || null,
      username: req.user?.username || 'system',
      action: 'إلغاء واصل صرف وقود',
      ipAddress: req.ip,
      details: `إلغاء ${tx.voucher_no || txId} واسترداد ${liters} لتر إلى ${tx.station}`
    });
    await logActorChange(db, req, 'إلغاء واصل صرف وقود', `${tx.voucher_no || txId} (+${liters} لتر)`);

    await syncFuelJson(db);
    const snapshot = await buildFuelSnapshot(db);
    return res.status(200).json({
      success: true,
      message: 'تم إلغاء الواصل واسترداد اللترات إلى رصيد المحطة بنجاح',
      data: snapshot
    });
  } catch (error) {
    await db.run('ROLLBACK;').catch(() => {});
    return sendServerError(res, error, 'Error deleting fuel transaction', 'تعذر إلغاء واصل الصرف');
  }
}
