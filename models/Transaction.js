const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({

    // 1. Donor Identification
    academicYear: { type: String, required: true, trim: true },
    donorId: { type: String, required: true, trim: true },
    donorName: { type: String, required: true, trim: true },
    donorType: { type: String, required: true, trim: true },

    // 2. Transaction Details
    generalAmt: { type: Number, default: 0 },
    zakkathAmt: { type: Number, default: 0 },

}, { timestamps: true });

module.exports = mongoose.model('transaction', transactionSchema);
