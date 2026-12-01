const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({

    // 1. Student & Academic Identification
    academicYear: { type: String, required: true, trim: true },
    registerNo: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    graduate: { type: String, required: true, enum: ['UG', 'PG'], trim: true },
    yearOfAdmission: { type: String, required: true, trim: true },
    semester: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    specialCategory: { type: String, required: true, trim: true },
    religion: { type: String, required: true, trim: true },

    // 2. Scholarship Type & Related Info
    sclrType: { type: String, required: true, default: 'Fresher', enum: ['Fresher', 'Renewal'], trim: true },
    hasAppliedOtherScholarships: { type: String, trim: true },
    jamathLetter: { type: String, trim: true },

    // 3. Previous Study Details
    lastStudiedInstitution: { type: String, trim: true },
    yearOfPassing: { type: Number },
    lastStudiedInstitutionPercentage: { type: Number },

    // 4. Attendance & Moral Records
    classAttendancePercentage: { type: Number, required: true, default: -1 },
    classAttendanceRemark: { type: String, required: true, default: 'Good', trim: true },
    deeniyathMoralAttendancePercentage: { type: Number, required: true, default: -1 },
    deeniyathMoralRemark: { type: String, required: true, default: 'Good', trim: true },

    // 5. Academic Performance
    semesterMarkPercentage: {
        type: Number,
        required: true,
        default: -1,
        set: v => {
            if (v === null || v === "" || v === undefined) return v;
            const num = Number(v);
            return isNaN(num) ? v : Number(num.toFixed(2));
        }
    },
    semesterArrear: { type: Number, required: true, default: 0 },
    sclr_test_score: { type: Number, default: null },

    // 6. Application Verification & Status
    tutorVerification: { type: Number, required: true, default: 0, enum: [0, 1] },
    applicationStatus: { type: Number, required: true, enum: [0, 1, 2], default: 0 },
    rejectionReasons: [{ type: String, trim: true }],
    tutorVerificationDetails: {
        type: {
            orphanOrSingleParent: { type: Boolean, default: false },
            hazrathOrMuaddin: { type: Boolean, default: false },
            eligibleForZakkath: { type: Boolean, default: false },
            needyButNotZakkath: { type: Boolean, default: false },
            remarks: { type: String, default: '', trim: true },
            verifiedBy: { type: String, default: '', trim: true },
            verifiedAt: { type: Date, default: null }
        },
        default: () => ({
            orphanOrSingleParent: false, hazrathOrMuaddin: false, eligibleForZakkath: false,
            needyButNotZakkath: false, remarks: '', recommended: false, verifiedBy: '', verifiedAt: null
        })
    },

    // 7. Financial Details
    lastYearCreditedAmount: { type: Number, default: 0 },
    currentYearCreditedAmount: { type: Number, default: 0 },

}, { timestamps: true });

applicationSchema.index(
    { registerNo: 1, academicYear: 1, semester: 1 },
    {
        unique: true,
        name: 'unique_student_semester_application'
    }
);

module.exports = mongoose.model("application", applicationSchema);