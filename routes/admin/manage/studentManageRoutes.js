const express = require('express');
const router = express.Router();
const { fetchStudentData, updateStudent, quickSaveStudent, deleteStudent } = require('../../../controller/admin/manage/studentManageController');

// -----------------------------------------------------------------------------------------------------------------

router.get('/fetchStudentData', fetchStudentData);
router.put('/updateStudent/:registerNo', updateStudent);
router.put('/quickSaveStudent/:registerNo', quickSaveStudent);
router.delete('/deleteStudent/:registerNo', deleteStudent);

// -----------------------------------------------------------------------------------------------------------------

module.exports = router