const express = require('express');
const router = express.Router();
const { fetchApplicationData, deleteApplication, updateApplication } = require('../../../controller/admin/manage/applnManageController');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// -----------------------------------------------------------------------------------------------------------------

// Configure multer

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = 'zamathfiles';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: function (req, file, cb) {
        const allowedTypes = /pdf|jpg|jpeg|png/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only PDF, JPG, JPEG, PNG files are allowed'));
        }
    }
});

// -----------------------------------------------------------------------------------------------------------------

// Routes

router.get('/fetchApplicationData', fetchApplicationData);
router.post('/deleteApplication', deleteApplication);
router.put('/updateApplication', upload.single('jamathLetterFile'), updateApplication);

// -----------------------------------------------------------------------------------------------------------------

module.exports = router;