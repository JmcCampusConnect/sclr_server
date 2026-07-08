const mongoose = require('mongoose');

const DepartmentSchema = new mongoose.Schema({
    department: { type: String, required: true, unique: true, trim: true },
    departmentName: { type: String, required: true, unique: true, trim: true },
}, { timestamps: true });

module.exports = mongoose.model('Department', DepartmentSchema);