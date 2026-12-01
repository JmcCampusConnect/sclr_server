const StudentModel = require('../models/Student');
const ApplicationModel = require('../models/Application');
const StaffModel = require('../models/Staff');
const AcademicModel = require('../models/Academic');
const DepartmentModel = require('../models/Department');
const DistributionModel = require('../models/Distribution');
const bcrypt = require('bcryptjs')
const { currentAcademicYear } = require('../utils/commonFunctions');

// -----------------------------------------------------------------------------------------------------------------

// For registering using hashing password ( Testing Purpose )

const registerUser = async (req, res) => {

    const { userId, userPassword } = req.body;

    try {

        const userExists = await StudentModel.findOne({ registerNo: userId });
        if (userExists) { return res.status(400).json({ message: "Register Number already in use" }) }
        const hashedPassword = await bcrypt.hash(userPassword, 10);
        await StaffModel.create({ staffName: userId, password: hashedPassword })
        res.status(201).json({ message: 'User created Successfully' });

    } catch (error) {
        console.error('Error in registering : ', error.message);
        res.status(500).json({ message: 'Internal Server Error' })
    }
}

// -----------------------------------------------------------------------------------------------------------------

// To check whether a register no is exists or not
 
const checkRegisterNo = async (req, res) => {

    const { registerNo } = req.query;

    try {
        
        if (!registerNo || typeof registerNo !== 'string') {
            return res.status(400).json({ success: false, message: "Register number is not valid." });
        }

        const normalizedRegisterNo = registerNo.trim().toUpperCase();
        const formatMatch = normalizedRegisterNo.match(/^(\d{2})([A-Z]{3})(\d{3})$/);

        if (!formatMatch) {
            return res.status(400).json({ success: false, message: "Register number is not valid." });
        }

        const departmentCode = formatMatch[2];
        const departmentExists = await DepartmentModel.findOne({ department: departmentCode }).lean();

        if (!departmentExists) {
            return res.status(400).json({ success: false, message: "Register number is not valid." });
        }

        const student = await StudentModel.findOne({ registerNo: normalizedRegisterNo });
        if (student) { return res.json({ message: 'Already Applied' }) }
        else { return res.status(200).json({ success: true, message: "Allow to apply" }) }
    } catch (err) {
        console.error("Error in checking register number in Student Model for applying application : ", err);
        return res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// To change password

const passwordChange = async (req, res) => {

    try {

        const { registerNo, password } = req.body;

        if (!registerNo || !password) {
            return res.status(400).json({ message: "Missing required fields" });
        }

        const student = await StudentModel.findOneAndUpdate({ registerNo }, { password });

        if (!student) return res.status(404).json({ message: "Student not found" });
        return res.status(200).json({ message: "Password updated successfully" });

    } catch (error) {
        console.error("Error updating password : ", error);
        res.status(500).json({ message: "Internal server error" });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// Forgot password

const forgotPassword = async (req, res) => {

    try {

        const { registerNo, aadharNo, mobileNo, newPassword } = req.body;

        // Step 1: First find the student by register number
        const student = await StudentModel.findOne({ 
            registerNo: { $regex: new RegExp(`^${registerNo}$`, 'i') }
        });
        
        // If student not found with register number
        if (!student) {
            return res.status(404).json({ 
                message: "Student not found with this Register Number. Please check and try again." 
            });
        }

        // Step 2: Check if mobile number is correct
        const isMobileCorrect = student.mobileNo === mobileNo;
        
        // Step 3: Check if aadhar number is correct
        const isAadharCorrect = student.aadharNo === aadharNo;

        // Step 4: Handle different scenarios
        if (!isMobileCorrect && !isAadharCorrect) {
            // Both are incorrect
            return res.status(400).json({ 
                message: "Both Mobile Number and Aadhar Number are incorrect. Please verify your details." 
            });
        } else if (!isMobileCorrect) {
            // Only mobile is incorrect
            return res.status(400).json({ 
                message: "invalid mobile number" 
            });
        } else if (!isAadharCorrect) {
            // Only aadhar is incorrect
            return res.status(400).json({ 
                message: "invalid aadhar number" 
            });
        }

        // Step 5: All validations passed - update the password
        const updatedStudent = await StudentModel.findOneAndUpdate(
            { registerNo }, 
            { password: newPassword },
            { new: true } 
        );

        if (!updatedStudent) {
            return res.status(500).json({ 
                message: "Failed to update password. Please try again." 
            });
        }

        return res.status(200).json({ 
            success: true,
            message: "Password updated successfully" 
        });

    } catch (error) {
        console.error("Error updating password : ", error);
        res.status(500).json({ 
            message: "Internal server error. Please try again later." 
        });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// Student details for student dashboard

const studentStatus = async (req, res) => {

    try {

        const { registerNo } = req.query;
        const academicYear = await currentAcademicYear();

        const applicant = await StudentModel.findOne({ registerNo }).lean();
        if (!applicant) {
            return res.status(404).json({ success: false, message: "Student not found" });
        }

        const applicationArr = await ApplicationModel.find({ registerNo, academicYear })
            .sort({ _id: -1 })
            .limit(1)
            .lean();
        const application = applicationArr[0];

        if (!application) {
            return res.status(404).json({ success: false, message: "Registration number not found" });
        }

        const studentData = { ...applicant, ...application, applicationId: application._id };
        return res.status(200).json({ success: true, student: studentData });

    } catch (err) {
        console.error('Error in student status : ', err);
        return res.status(500).json({ success: false, message: "Internal server error" });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// Student details for application menu

const fetchStudentData = async (req, res) => {

    const { registerNo } = req.query;

    try {

        const academicYear = await currentAcademicYear();
        if (!academicYear) return res.status(404).json({ message: "Active academic year not found" });

        const student = await StudentModel.findOne({ registerNo })
            .select('-governmentScholarship -createdAt -updatedAt -__v -_id')
            .lean();
        if (!student) return res.status(404).json({ message: "Student not found" });

        const applications = await ApplicationModel.find({ registerNo, academicYear }).lean().sort({ _id: -1 });
        const academicData = await AcademicModel.findOne({ academicYear }).lean();
        const endDate = new Date(academicData.applnEndDate);
        endDate.setHours(23, 59, 59, 999);
        const isDateEnded = new Date() > endDate;

        let canApply = true;
        let adminCanApply = true;

        if (student.isSemBased === 1) {
            if (isDateEnded || applications.length >= 2) { canApply = false }
            else { canApply = true }
        }
        else {
            if (isDateEnded || applications.length >= 1) { canApply = false }
            else { canApply = true }
        }

        if (student.isSemBased === 1) {
            if (applications.length >= 2) { adminCanApply = false }
            else { adminCanApply = true }
        }
        else {
            if (applications.length >= 1) { adminCanApply = false }
            else { adminCanApply = true }
        }

        const latestApplication = await ApplicationModel.findOne({ registerNo }).sort({ _id: -1 }).lean();
        const studentApplnData = JSON.parse(JSON.stringify(latestApplication ? { ...student, ...latestApplication } : { ...student }));

        const removeFields = [
            "jamathLetter", "sclrType", "_id",
            "lastStudiedInstitution", "lastStudiedInstitutionPercentage", "yearOfPassing",
            "classAttendancePercentage", "classAttendanceRemark",
            "deeniyathMoralAttendancePercentage", "deeniyathMoralRemark",
            "semesterMarkPercentage", "semesterArrear", "semesterGrade",
            "tutorVerification", "applicationStatus", "rejectionReasons",
            "createdAt", "updatedAt", "__v", "isSemBased", "tutorVerificationDetails"
        ];

        if (canApply) removeFields.push("semester");
        removeFields.forEach(field => delete studentApplnData[field]);
        return res.json({ status: 200, student: studentApplnData, canApply, adminCanApply });

    } catch (err) {
        console.error("Error fetching student data for login application : ", err);
        res.status(500).json({ message: "Internal server error", error: err.message });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// Application save through register application menu

const registerApplication = async (req, res) => {

    let savedStudent;

    try {

        const academicYear = await currentAcademicYear();
        const formData = { ...req.body };
        
        // ✅ CHECK 1: Validate required fields
        const { registerNo, semester } = formData;
        if (!registerNo || !semester) {
            return res.status(400).json({
                status: 400,
                message: "Register Number and Semester are required"
            });
        }

        // ✅ CHECK 2: Check for existing application for this specific semester
        const existingApp = await ApplicationModel.findOne({
            registerNo: registerNo,
            semester: semester,
            academicYear: academicYear
        });

        if (existingApp) {
            return res.status(400).json({
                status: 400,
                message: `You have already submitted an application for ${semester} semester.`
            });
        }

        // ✅ CHECK 3: Check total applications limit
        const totalApps = await ApplicationModel.countDocuments({
            registerNo: registerNo,
            academicYear: academicYear
        });

        // Check if student already exists in database
        const existingStudent = await StudentModel.findOne({ registerNo });
        
        if (existingStudent) {
            if (existingStudent.isSemBased === 1) {
                if (totalApps >= 2) {
                    return res.status(400).json({
                        status: 400,
                        message: "You have already submitted the maximum number of applications for this academic year."
                    });
                }
            } else {
                if (totalApps >= 1) {
                    return res.status(400).json({
                        status: 400,
                        message: "You have already submitted an application for this academic year."
                    });
                }
            }
        }

        // ✅ CHECK 4: Check if student already registered (prevent duplicate student creation)
        if (existingStudent) {x``
            return res.status(400).json({
                status: 400,
                message: "This Register Number is already registered. Please use the login application."
            });
        }

        // ✅ CHECK 5: File upload handling
        if (req.file) { 
            formData.jamathLetter = req.file.path; 
        }

        // Proceed with saving
        const studentBasicDetails = new StudentModel(formData);
        const studentOtherDetails = new ApplicationModel({ 
            ...formData, 
            academicYear,
            sclr_test_score: null
        });
        
        savedStudent = await studentBasicDetails.save();
        await studentOtherDetails.save();
        
        return res.status(201).json({ 
            status: 201, 
            message: 'Application registered successfully' 
        });

    } catch (error) {
        if (savedStudent?._id) { 
            await StudentModel.findByIdAndDelete(savedStudent._id); 
        }
        if (error.code === 11000) {
            return res.status(400).json({
                status: 400,
                message: 'An application already exists for this semester.'
            });
        }
        console.error('Error in saving register application:', error.message);
        return res.status(500).json({ 
            status: 500,
            message: 'Internal Server Error' 
        });
    }
}

// -----------------------------------------------------------------------------------------------------------------

// Application save through login application menu

const loginApplication = async (req, res) => {

    const { registerNo, semester, academicYear } = req.body;

    try {

        const currAcademicYear = await currentAcademicYear();
        const formData = { ...req.body };

        // Check for existing application for this specific semester
        const existingApp = await ApplicationModel.findOne({
            registerNo: registerNo,
            semester: semester,
            academicYear: currAcademicYear
        });

        if (existingApp) {
            return res.status(400).json({
                status: 400,
                message: `You have already submitted an application for ${semester} semester.`
            });
        }

        const totalApps = await ApplicationModel.countDocuments({
            registerNo: registerNo,
            academicYear: currAcademicYear
        });

        const student = await StudentModel.findOne({ registerNo });
        
        if (student && student.isSemBased === 1) {
            if (totalApps >= 2) {
                return res.status(400).json({
                    status: 400,
                    message: "You have already submitted the maximum number of applications for this academic year."
                });
            }
        } else {
            if (totalApps >= 1) {
                return res.status(400).json({
                    status: 400,
                    message: "You have already submitted an application for this academic year."
                });
            }
        }

        formData.lastYearCreditedAmount = Number(formData.lastYearCreditedAmount) || 0;
        formData.currentYearCreditedAmount = Number(formData.currentYearCreditedAmount) || 0;

        if (currAcademicYear !== academicYear) {
            formData.lastYearCreditedAmount = formData.currentYearCreditedAmount;
            formData.currentYearCreditedAmount = 0;
        }
        
        if (req.file) { 
            formData.jamathLetter = req.file.path; 
        }

        const studentApplicationDetails = new ApplicationModel({ 
            ...formData, 
            academicYear: currAcademicYear,
            sclr_test_score: null
        });
        await studentApplicationDetails.save();

        if (formData.registerNo) {
            const studentFields = Object.keys(StudentModel.schema.paths)
                .filter(field => !['createdAt', 'updatedAt', '__v'].includes(field));
            const updateData = { $set: {} };
            
            for (const key of Object.keys(formData)) {
                if (studentFields.includes(key)) {
                    updateData.$set[key] = formData[key];
                }
            }
            
            if (formData.siblingsStatus === "No") {
                updateData.$unset = {
                    siblingsCount: "",
                    siblingsOccupation: "",
                    siblingsIncome: ""
                };
            }
            
            await StudentModel.findOneAndUpdate(
                { registerNo: formData.registerNo },
                updateData,
                { new: true }
            );
        }

        return res.status(201).json({ 
            status: 201, 
            message: 'Application registered successfully' 
        });

    } catch (error) {
        console.error('Error in saving login application:', error.message);
        return res.status(500).json({ message: 'Internal Server Error' });
    }
}

// -----------------------------------------------------------------------------------------------------------------

module.exports = { registerUser, passwordChange, studentStatus, registerApplication, forgotPassword, checkRegisterNo, fetchStudentData, loginApplication }