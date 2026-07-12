const ApplicationModel = require('../models/Application');
const Staff = require('../models/Staff');
const StaffModel = require('../models/Staff');
const StudentModel = require('../models/Student');
const { currentAcademicYear } = require('../utils/commonFunctions');
const mongoose = require("mongoose");

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Password Change for Staffs 

const staffPasswordChange = async (req, res) => {

    const { staffId, password } = req.body;

    try {
        const updatedStaff = await StaffModel.findOneAndUpdate(
            { staffId },
            { password: password },
            { new: true }
        )
        if (!updatedStaff) { return res.status(404).json({ error: 'Staff not found' }) }
        res.json(updatedStaff);
    } catch (err) {
        console.error('Error in updating password pf staff : ', err);
        res.status(500).json({ error: 'Failed to update password' });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Get student data for COE

const getStudentCOE = async (req, res) => {

    try {

        const academicYear = await currentAcademicYear();
        
        // Get ALL students for the academic year
        const allStudents = await ApplicationModel.find({ academicYear });
        
        // Separate pending and completed
        const pending = allStudents.filter(st => 
            st.semesterMarkPercentage === -1 || 
            st.semesterMarkPercentage === null || 
            st.semesterMarkPercentage === "" || 
            st.semesterMarkPercentage === undefined
        );
        
        const completed = allStudents.filter(st => 
            st.semesterMarkPercentage !== -1 && 
            st.semesterMarkPercentage !== null && 
            st.semesterMarkPercentage !== "" && 
            st.semesterMarkPercentage !== undefined
        );

        // Sort both arrays by semester
        const semesterOrder = {
            I: 1, II: 2, III: 3,
            IV: 4, V: 5, VI: 6
        };
        
        const sortedPending = pending.sort(
            (a, b) => (semesterOrder[a.semester] || 99) - (semesterOrder[b.semester] || 99)
        );
        
        const sortedCompleted = completed.sort(
            (a, b) => (semesterOrder[a.semester] || 99) - (semesterOrder[b.semester] || 99)
        );

        // Combine: pending first, then completed
        const allStudentsData = [...sortedPending, ...sortedCompleted];

        return res.status(200).json({
            data: allStudentsData,
            success: true,
            counts: {
                totalApplications: allStudents.length,
                pending: pending.length,
                completed: completed.length,
            },
        });

    } catch (err) {
        console.error("Error fetching student data for COE : ", err);
        return res.status(500).json({
            success: false,
            message: "Server error while fetching students",
            error: err.message,
        });
    }
};

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Save student for COE

const saveStudentMark = async (req, res) => {

    try {

        const { changedStudents } = req.body;

        if (!changedStudents || !Array.isArray(changedStudents)) {
            return res.status(400).json({ message: "Invalid request data" });
        }

        const updates = await Promise.all(
            changedStudents.map(async (student) => {
                const filter = student._id
                    ? { _id: student._id }
                    : { registerNo: student.registerNo };

                return ApplicationModel.findOneAndUpdate(
                    filter,
                    {
                        $set: {
                            semesterMarkPercentage: student.semesterMarkPercentage,
                            semesterArrear: student.semesterArrear,
                            semesterGrade: student.semesterGrade,
                        },
                    },
                    { new: true }
                );
            })
        );

        res.status(200).json({
            message: "Students updated successfully",
            updatedStudents: updates.filter((s) => s),
        });

    } catch (error) {
        console.error("Error updating students for COE : ", error);
        res.status(500).json({ message: "Server error", error });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Get student for class attendance ( JMCRAA, JMCRAS, JMCRAW )

const getStudentClassAttendance = async (req, res) => {

    const userId = req.body.userId;

    const condition = (userId === "JMCRAA" ? "Aided" : userId === "JMCRAS" ? "SFM" : "SFW");

    try {

        const ac_year = await currentAcademicYear();
        const staffData = await StaffModel.findOne({ staffId: userId });

        // Get total count
        const totalCount = await ApplicationModel.countDocuments({
            category: condition, 
            academicYear: ac_year,
        });

        // Get counts for pending and completed
        const notMarkedCount = await ApplicationModel.countDocuments({
            category: condition, 
            academicYear: ac_year,
            classAttendancePercentage: -1,
        });

        const markedCount = totalCount - notMarkedCount;

        // Get ALL students data (both pending and completed)
        const allStudentData = await ApplicationModel.find({
            category: condition, 
            academicYear: ac_year,
        });

        res.status(200).json({
            staffData: staffData,
            studentData: allStudentData,
            counts: {
                totalApplications: totalCount,
                completed: markedCount,
                pending: notMarkedCount
            }
        })

    } catch (err) {
        console.error("Error getting staff data and counts for class attendance : ", err);
        res.status(500).json({ message: "Error fetching attendance data" });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Save attendance for class attendance ( JMCRAA, JMCRAS, JMCRAW )

// Save attendance for class attendance ( JMCRAA, JMCRAS, JMCRAW )
const saveClassAttendance = async (req, res) => {

    const { enteredData } = req.body;

    try {

        const ac_year = await currentAcademicYear();
        const updatePromises = enteredData.map(stu =>
            ApplicationModel.updateOne(
                { registerNo: stu.regNo, academicYear: ac_year, _id: stu._id },
                {
                    $set: {
                        classAttendancePercentage: stu.percentage,
                        classAttendanceRemark: stu.remark
                    }
                }
            ).exec()
        )
        await Promise.all(updatePromises);
        
        const studentIds = enteredData.map(stu => stu._id);
        const updatedStudents = await ApplicationModel.find({
            _id: { $in: studentIds }
        });

        res.status(200).json({ 
            message: "Attendance updated successfully",
            data: updatedStudents 
        });
    } catch (error) {
        console.error('Error in saving class attendance : ', error);
        res.status(500).json({ message: "Error updating attendance" });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Get Students for Deeniyath Moral 

const getStudentDM = async (req, res) => {

    const { userId } = req.body;
    const ac_year = await currentAcademicYear();

    let baseCondition = {};

    switch (userId) {

        case "JMCDM":
            baseCondition = {
                religion: "Muslim",
                academicYear: ac_year,
                category: { $in: ["SFM", "Aided"] }
            };
            break;

        case "JMCDW":
            baseCondition = {
                religion: "Muslim",
                academicYear: ac_year,
                category: "SFW"
            };
            break;

        case "JMCMM":
            baseCondition = {
                religion: { $ne: "Muslim" },
                academicYear: ac_year,
                category: { $in: ["SFM", "Aided"] }
            };
            break;

        case "JMCMW":
            baseCondition = {
                religion: { $ne: "Muslim" },
                academicYear: ac_year,
                category: "SFW"
            };
            break;

        default: baseCondition = {};
    }

    try {

        // Get ALL students
        const students = await ApplicationModel.find(baseCondition);
        const StaffData = await StaffModel.find({ staffId: userId })

        // Count pending (percentage = -1)
        const pendingCount = await ApplicationModel.countDocuments({
            ...baseCondition, 
            deeniyathMoralAttendancePercentage: -1
        });

        // Count completed (percentage != -1)
        const completedCount = await ApplicationModel.countDocuments({
            ...baseCondition, 
            deeniyathMoralAttendancePercentage: { $ne: -1 }
        });

        const totalCount = students.length;

        res.json({
            students: students,
            counts: {
                completed: completedCount,
                pending: pendingCount,
                totalApplications: totalCount
            },
            StaffData: StaffData
        });
    } catch (error) {
        console.error('Error in fetching students for DM : ', error)
        res.status(500).json({ error: error.message });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Save Students for Deeniyath Moral 

const saveDMattendance = async (req, res) => {

    const studentsData = req.body;
    const ac_year = await currentAcademicYear();

    try {

        const bulkOps = studentsData.map(student => ({
            updateOne: {
                filter: { registerNo: student.registerNo, academicYear: ac_year },
                update: {
                    $set: {
                        deeniyathMoralRemark: student.remark,
                        deeniyathMoralAttendancePercentage: student.percentage
                    }
                }
            }
        }))

        if (bulkOps.length > 0) {
            const result = await ApplicationModel.bulkWrite(bulkOps);
            res.json({ message: "Update successful", result });
        } else {
            res.status(400).json({ message: "No student data to update" });
        }
    } catch (error) {
        console.error("Error while updating deeniyath and moral : ", error);
        res.status(500).json({ message: "Error during update" });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// Fetch students for TPS and PPS

const sclrStudents = async (req, res) => {

    try {

        let { staffId } = req.query;
        const academicYear = await currentAcademicYear();
        const registerNos = await ApplicationModel.distinct("registerNo", {
            academicYear, applicationStatus: 0
        });

        if (registerNos.length === 0) {
            return res.status(200).json({
                success: true,
                data: [],
                total: 0,
                pending: 0,
                complete: 0
            });
        }

        const categoryMap = {
            JMCGSA: "Aided",
            JMCGSM: "SFM",
            JMCGSW: "SFW",
        };

        const categoryFilter = categoryMap[staffId];

        if (!categoryFilter) {
            return res.status(400).json({
                success: false,
                message: "Invalid staffId"
            });
        }

        const allStudents = await StudentModel.find({
            registerNo: { $in: registerNos },
            category: categoryFilter
        }, {
            registerNo: 1, name: 1, category: 1, governmentScholarship: 1, department: 1
        }).lean();

        const pending = allStudents.filter(stu => stu.governmentScholarship === 0).length;

        const complete = allStudents.filter(stu => stu.governmentScholarship === 1 || stu.governmentScholarship === 2).length;

        return res.status(200).json({
            success: true,
            data: allStudents,
            total: allStudents.length,
            pending, 
            complete
        });

    } catch (error) {
        console.error("Error fetching students for sclr staff : ", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch student data",
            error: error.message
        });
    }
};

// -------------------------------------------------------------------------------------------------------------------------------------------------

// For data saving for TPS and PPS

const submitAppliedScholarship = async (req, res) => {

    try {

        const { staffId, appliedList } = req.body;

        if (!staffId) {
            return res.status(400).json({ success: false, message: "staffId is required" });
        }

        if (!appliedList || typeof appliedList !== "object") {
            return res.status(400).json({ success: false, message: "Invalid appliedList" });
        }

        const updateEntries = Object.entries(appliedList);

        if (updateEntries.length === 0) {
            return res.json({ success: true, message: "No changes to update" });
        }

        const updates = updateEntries.map(([id, value]) => ({
            updateOne: {
                filter: { _id: new mongoose.Types.ObjectId(id) },
                update: { $set: { governmentScholarship: value } }
            }
        }));

        await StudentModel.bulkWrite(updates);

        res.json({ success: true, message: "Updated successfully" });

    } catch (error) {
        console.error("Scholarship Update Error:", error);
        res.status(500).json({ success: false, message: "Server Error" });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// For tutor verification fetch details

const tutorStudents = async (req, res) => {

    try {

        const { userId } = req.query;

        const academicYear = await currentAcademicYear();
        const staff = await StaffModel.findOne({ staffId: userId });

        if (!staff) {
            return res.status(404).json({ message: 'Staff member not found' });
        }

        const students = await StudentModel.find({
            department: staff.department,
            section: staff.section,
            category: staff.category,
            yearOfAdmission: staff.batch
        });

        const studentRegNos = students.map(s => s.registerNo);

        // Get ALL applications
        const applications = await ApplicationModel.find({
            yearOfAdmission: staff.batch,
            department: staff.department,
            category: staff.category,
            academicYear: academicYear,
            registerNo: { $in: studentRegNos },
            applicationStatus: 0
        });

        return res.status(200).json(applications);

    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Server error' });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

// For tutor verification fetch details

const saveTutorVerification = async (req, res) => {

    try {

        const { id } = req.params;

        const { tutorVerificationDetails, tutorVerification } = req.body;

        if (!tutorVerificationDetails) {
            return res.status(400).json({ message: "Missing verification details" });
        }

        if (![0, 1, 2].includes(tutorVerification)) {
            return res.status(400).json({ message: "Invalid tutorVerification value" });
        }

        const updatedDoc = await ApplicationModel.findByIdAndUpdate(
            id,
            {
                $set: {
                    tutorVerificationDetails: tutorVerificationDetails,
                    tutorVerification: tutorVerification
                }
            },
            { new: true }
        );

        if (!updatedDoc) {
            return res.status(404).json({ message: "Student application not found" });
        }

        return res.status(200).json({
            message: "Tutor verification updated successfully",
            data: updatedDoc
        });

    } catch (error) {
        console.error("Error updating tutor verification:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}

// -------------------------------------------------------------------------------------------------------------------------------------------------

module.exports = {
    getStudentCOE, submitAppliedScholarship, saveStudentMark, saveTutorVerification,
    sclrStudents, staffPasswordChange, getStudentClassAttendance,
    saveClassAttendance, getStudentDM, tutorStudents, saveDMattendance
}