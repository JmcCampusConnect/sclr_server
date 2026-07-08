
const mongoose = require('mongoose');

const staffSchema = new mongoose.Schema({

    // 1. Basic Identification
    staffId: { type: String, required: true, unique: true, trim: true },
    staffName: { type: String, default: 'Unknown', trim: true },

    // 2. Academic Assignment
    batch: { type: String, trim: true },
    department: { type: String, trim: true },
    category: { type: String, trim: true },
    section: { type: String, trim: true },

    // 3. Role & Access Control
    role: { type: Number, default: 0 }, 

    // 4. Security
    password: { type: String, required: true, trim: true },
    
}, { timestamps: true });

module.exports = mongoose.model('staff', staffSchema);
