const mongoose = require('mongoose');

const donorSchema = new mongoose.Schema({

    // 1. Donor Identification
    donorId: { type: String, required: true, trim: true },
    donorName: { type: String, required: true, trim: true },
    donorType: { type: String, required: true, trim: true },
    panOrAadhaar: { type: String, trim: true },

    // 2. Contact Information
    mobileNo: { type: String, trim: true },
    emailId: { type: String, trim: true },

    // 3. Address Details
    address: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pinCode: { type: Number }

}, { timestamps: true });

module.exports = mongoose.model('donor', donorSchema);