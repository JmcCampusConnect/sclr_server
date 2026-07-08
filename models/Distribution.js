const mongoose = require('mongoose');

const distributionSchema = new mongoose.Schema({

    // 1. Academic Information
    academicYear: { type: String, required: true, trim: true },

    // 2. Donor Details
    donorId: { type: String, required: true, trim: true },
    donorName: { type: String, required: true, trim: true },
    donorType: { type: String, required: true, trim: true },

    // 3. Student Details
    registerNo: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    graduate: { type: String, required: true, trim: true },
    semester: { type: String, required: true, trim: true },

    // 4. Scholarship Details
    sclrType: { type: String, required: true, enum: ['Fresher', 'Renewal'], trim: true },
    amtType: { type: String, required: true, enum: ['generalBal', 'zakkathBal'], trim: true },

    // 5. Distribution Details
    givenAmt: { type: Number, required: true, default: 0 },

}, { timestamps: true });

module.exports = mongoose.model('distribution', distributionSchema);
