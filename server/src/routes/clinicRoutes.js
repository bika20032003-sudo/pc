import express from 'express';
import {
  getClinicSheets,
  getClinicPatients,
  getClinicSheetById,
  createClinicSheet,
  updateClinicSheet,
  deleteClinicSheet,
  deleteClinicPatient
} from '../controllers/clinicController.js';
import { authenticateToken, requireSectionAccess } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', authenticateToken, requireSectionAccess('clinic'), getClinicSheets);
router.get('/patients', authenticateToken, requireSectionAccess('clinic'), getClinicPatients);
router.get('/:id', authenticateToken, requireSectionAccess('clinic'), getClinicSheetById);
router.post('/', authenticateToken, requireSectionAccess('clinic'), createClinicSheet);
router.put('/:id', authenticateToken, requireSectionAccess('clinic'), updateClinicSheet);
router.delete('/patients/:id', authenticateToken, requireSectionAccess('clinic'), deleteClinicPatient);
router.delete('/:id', authenticateToken, requireSectionAccess('clinic'), deleteClinicSheet);

export default router;
