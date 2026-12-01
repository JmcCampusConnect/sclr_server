const express = require('express');
const router = express.Router();
const multer = require('multer');
const { fetchStudents, fetchDonors, sclrDistributions, rejectApplications, quickRejection, quickRejectApplications, uploadSclrTestScores } = require('../../controller/admin/sclrAdministrationController');

const excelUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
}).single('excelFile');

const handleExcelUpload = (req, res, next) => {
    excelUpload(req, res, (error) => {
        if (error) {
            const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
            return res.status(status).json({ message: error.message });
        }
        next();
    });
};

// -----------------------------------------------------------------------------------------------------------------

router.get('/fetchStudents', fetchStudents);
router.get('/fetchDonors', fetchDonors);
router.post('/sclrDistributions', sclrDistributions);
router.post('/uploadSclrTestScores', handleExcelUpload, uploadSclrTestScores);
router.post('/rejectApplications', rejectApplications);
router.get('/quickRejection', quickRejection);
router.post('/quickRejectApplications', quickRejectApplications);


// -----------------------------------------------------------------------------------------------------------------

module.exports = router;