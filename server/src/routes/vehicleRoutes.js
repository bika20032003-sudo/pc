import express from 'express';
import {
  getVehicleList,
  createVehicle,
  updateVehicle,
  deleteVehicle,
  replaceVehicleList
} from '../controllers/vehicleController.js';
import { authenticateToken, requireAdmin, requireSectionAccess } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authenticateToken, requireSectionAccess('vehicles', 'fuel'), getVehicleList);
router.post('/replace', authenticateToken, requireAdmin, replaceVehicleList);
router.post('/', authenticateToken, requireSectionAccess('vehicles'), createVehicle);
router.put('/:id', authenticateToken, requireSectionAccess('vehicles'), updateVehicle);
router.delete('/:id', authenticateToken, requireSectionAccess('vehicles'), deleteVehicle);

export default router;

