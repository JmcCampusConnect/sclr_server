const StudentModel = require('../../../models/Student');
const ApplicationModel = require('../../../models/Application');
const DistributionModel = require('../../../models/Distribution');
const { currentAcademicYear } = require('../../../utils/commonFunctions');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ----------------------------------------------------------------------------------------------------------------

// Fetch applications for Application Management
 
const fetchApplicationData = async (req, res) => {

    try {

        const academicYear = await currentAcademicYear();
        if (!academicYear) {
            return res.status(400).json({ message: "Academic year not found." });
        }

        const applications = await ApplicationModel.find({ academicYear }).select(`
            registerNo name department graduate yearOfAdmission semester category religion
            semesterMarkPercentage semesterGrade semesterArrear specialCategory
            classAttendancePercentage classAttendanceRemark applicationStatus 
            tutorVerification
            deeniyathMoralAttendancePercentage deeniyathMoralRemark jamathLetter
            tutorVerificationDetails
        `).lean();

        for (const app of applications) {
            const student = await StudentModel.findOne({ registerNo: app.registerNo })
                .select("section mobileNo aadharNo")
                .lean();

            app.applicationId = app._id;
            delete app._id;

            if (student) {
                app.studentId = student._id;
                app.section = student.section ?? null;
                app.mobileNo = student.mobileNo ?? null;
                app.aadharNo = student.aadharNo ?? null;
            } else {
                app.studentId = null;
                app.section = null;
                app.mobileNo = null;
                app.aadharNo = null;
            }

            if (!app.tutorVerificationDetails) {
                app.tutorVerificationDetails = {
                    orphanOrSingleParent: false,
                    hazrathOrMuaddin: false,
                    eligibleForZakkath: false,
                    needyButNotZakkath: false,
                    remarks: '',
                    verifiedBy: '',
                    verifiedAt: ''
                };
            }

            const distributionCount = await DistributionModel.countDocuments({
                registerNo: app.registerNo,
                academicYear: academicYear
            });
            
            app.hasDistribution = distributionCount > 0;
            app.distributionCount = distributionCount;
        }

        return res.status(200).json({
            message: "Applications fetched successfully",
            count: applications.length, 
            data: applications
        });

    } catch (error) {
        console.error('Error in fetching applications for appln manage : ', error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

// ----------------------------------------------------------------------------------------------------------------

// For deleting an application

const deleteApplication = async (req, res) => {

    try {

        const { id } = req.body;

        if (!id) return res.status(400).json({ message: "ID is required" });

        const deleted = await ApplicationModel.findByIdAndDelete(id);

        if (!deleted) {
            return res.status(404).json({ message: "Application not found" });
        }

        return res.status(200).json({ message: "Application deleted successfully" });

    } catch (error) {
        console.error("Delete Error : ", error);
        return res.status(500).json({ message: "Server error while deleting" });
    }
}

// ----------------------------------------------------------------------------------------------------------------

// For updating an application

const updateApplication = async (req, res) => {

    try {

        const { oldRegNo, applicationId } = req.body;
        const formData = req.body;
        const file = req.file;

        if (!oldRegNo || !applicationId) {
            return res.status(400).json({ message: "Missing required identifiers" });
        }

        if (formData.tutorVerificationDetails && typeof formData.tutorVerificationDetails === 'string') {
            try {
                formData.tutorVerificationDetails = JSON.parse(formData.tutorVerificationDetails);
            } catch (parseError) {
                console.warn('Unable to parse tutorVerificationDetails JSON:', parseError);
            }
        }

        // Get the application first to check if it exists
        const application = await ApplicationModel.findById(applicationId);
        if (!application) {
            return res.status(404).json({ message: "Application not found" });
        }

        // Parse numeric fields
        const numericFields = [
            "classAttendancePercentage",
            "deeniyathMoralAttendancePercentage",
            "semesterMarkPercentage",
            "semesterArrear",
            "yearOfPassing",
            "lastStudiedInstitutionPercentage"
        ];

        numericFields.forEach(field => {
            if (formData[field] !== undefined && formData[field] !== "") {
                formData[field] = Number(formData[field]);
            }
        });

        /* ========= ONLY UPDATE THE SPECIFIC APPLICATION ========= */
        const applicationFields = [
            "semester", "specialCategory",
            "classAttendancePercentage", "classAttendanceRemark",
            "deeniyathMoralAttendancePercentage", "deeniyathMoralRemark",
            "semesterMarkPercentage", "semesterArrear",
            "tutorVerification", "applicationStatus",
            "sclrType", "hasAppliedOtherScholarships",
            "lastStudiedInstitution", "yearOfPassing",
            "lastStudiedInstitutionPercentage"
        ];

        const applicationUpdate = {};
        applicationFields.forEach(f => {
            if (formData[f] !== undefined) {
                applicationUpdate[f] = formData[f];
            }
        });

        // Handle tutor verification details if provided
        if (formData.tutorVerificationDetails) {
            applicationUpdate.tutorVerificationDetails = formData.tutorVerificationDetails;
        }

        // Handle file upload
        if (file) {
            applicationUpdate.jamathLetter = file.filename;
        }

        // Update only the specific application
        if (Object.keys(applicationUpdate).length > 0) {
            await ApplicationModel.findByIdAndUpdate(
                applicationId,
                { $set: applicationUpdate },
                { runValidators: true, new: true }
            );
        }

        /* ========= UPDATE DISTRIBUTION SEMESTER IF CHANGED ========= */
        if (formData.semester !== undefined && formData.semester !== application.semester) {
            const currentAcademicYear = application.academicYear;
            await DistributionModel.updateMany(
                {
                    registerNo: oldRegNo,
                    academicYear: currentAcademicYear,
                },
                { $set: { semester: formData.semester } }
            );
        }

        // Get the updated application
        const updatedApplication = await ApplicationModel.findById(applicationId);

        return res.status(200).json({
            message: "Application updated successfully",
            updatedApplication: updatedApplication,
            updatedFields: Object.keys(applicationUpdate)
        });

    } catch (error) {
        console.error("Error in updating application: ", error);
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Duplicate value error",
                field: Object.keys(error.keyValue)[0]
            });
        }
        return res.status(500).json({
            message: "Server error while updating data",
            error: error.message
        });
    }
};

// ----------------------------------------------------------------------------------------------------------------

module.exports = { fetchApplicationData, deleteApplication, updateApplication };