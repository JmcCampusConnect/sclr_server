const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({

    // 1. Basic Information
    registerNo: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    password: { type: String, required: true, trim: true },
    religion: { type: String, required: true, trim: true },

    // 2. Academic Information
    yearOfAdmission: { type: String, required: true, trim: true },
    graduate: { type: String, trim: true },
    department: { type: String, trim: true },
    section: { type: String, trim: true },
    category: { type: String, required: true, trim: true },

    // 3. Contact & Identity Details
    mobileNo: { type: String, trim: true },
    aadharNo: { type: String, trim: true },
    address: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pinCode: { type: Number },

    // 4. Family Information
    parentName: { type: String, trim: true },
    parentNo: { type: String, trim: true },
    parentOccupation: { type: String, trim: true },
    parentAnnualIncome: { type: Number },

    // 5. Sibling Information
    siblingsStatus: { type: String, enum: ['Yes', 'No'], default: 'No', trim: true },
    siblingsCount: { type: Number },
    siblingsOccupation: { type: String, trim: true },
    siblingsIncome: { type: Number },

    // 6. Miscellaneous / Status Fields
    hostelStatus: { type: String, enum: ['Yes', 'No'], default: 'No', trim: true },
    governmentScholarship: { type: Number, required: true, default: 0, enum: [0, 1, 2] },
    isSemBased: { type: Number, required: true, default: 0, enum: [0, 1] },
    totalCreditedAmount: { type: Number, default: 0 },

}, { timestamps: true });

module.exports = mongoose.model("student", studentSchema);