const StudentModel = require('../../models/Student');
const ApplicationModel = require('../../models/Application');
const DonorModel = require('../../models/Donor');
const FundModel = require('../../models/Fund');
const DistributionModel = require('../../models/Distribution');
const { currentAcademicYear } = require('../../utils/commonFunctions');
const XLSX = require('xlsx');

// ---------------------------------------------------------------------------------------------------------------------------------------------

const escapeRegex = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getYearGroupFromSemester = (semester = "") => {
    const normalized = String(semester || "").trim().toUpperCase();
    if (["I", "II"].includes(normalized)) return "I";
    if (["III", "IV"].includes(normalized)) return "II";
    if (["V", "VI"].includes(normalized)) return "III";
    return null;
};

const uploadSclrTestScores = async (req, res) => {

    if (!req.file) {
        return res.status(400).json({ message: 'Please upload an Excel file.' });
    }

    if (!/\.(xlsx|xls)$/i.test(req.file.originalname)) {
        return res.status(400).json({ message: 'Please upload an .xlsx or .xls file.' });
    }

    let rows;
    try {
        const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!worksheet) {
            return res.status(400).json({ message: 'The Excel file has no worksheets.' });
        }
        rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null, blankrows: false });
    } catch (error) {
        return res.status(400).json({ message: 'The uploaded file is not a valid Excel workbook.' });
    }

    if (rows.length < 2) {
        return res.status(400).json({ message: 'The Excel file has no score rows.' });
    }

    const headers = rows[0].map((header) => String(header ?? '').trim().toLowerCase());
    const registerNoIndex = headers.findIndex((header) => ['regno', 'registerno'].includes(header));
    const scoreIndex = headers.indexOf('sclr_test_score');

    if (registerNoIndex === -1 || scoreIndex === -1) {
        return res.status(400).json({
            message: 'The Excel file must include registerNo (or regno) and sclr_test_score columns.'
        });
    }

    const scores = [];
    const seenRegisterNos = new Set();
    for (let index = 1; index < rows.length; index += 1) {
        const row = rows[index];
        const registerNo = String(row[registerNoIndex] ?? '').trim().toUpperCase();
        const rawScore = row[scoreIndex];
        const score = typeof rawScore === 'number'
            ? rawScore
            : rawScore === null || rawScore === undefined || String(rawScore).trim() === ''
                ? NaN
                : Number(String(rawScore).trim());

        if (!registerNo || !Number.isFinite(score)) {
            return res.status(400).json({
                message: `Invalid registration number or score on Excel row ${index + 1}.`
            });
        }

        if (seenRegisterNos.has(registerNo)) {
            return res.status(400).json({
                message: `Duplicate registration number ${registerNo} on Excel row ${index + 1}.`
            });
        }

        seenRegisterNos.add(registerNo);
        scores.push({ registerNo, score });
    }

    try {
        const academicYear = await currentAcademicYear();
        if (!academicYear) {
            return res.status(409).json({ message: 'Active academic year not found.' });
        }

        const result = await ApplicationModel.bulkWrite(
            scores.map(({ registerNo, score }) => ({
                updateMany: {
                    filter: { registerNo, academicYear, applicationStatus: 0 },
                    update: { $set: { sclr_test_score: score } },
                    upsert: false
                }
            }))
        );

        return res.status(200).json({
            message: 'SCLR test scores uploaded successfully.',
            rowsProcessed: scores.length,
            matchedApplications: result.matchedCount,
            updatedApplications: result.modifiedCount
        });
    } catch (error) {
        console.error('Error uploading SCLR test scores:', error);
        return res.status(500).json({ message: 'Server error while updating SCLR test scores.' });
    }
};

// Fetch students for Admin Sclr Admisnistration

const fetchStudents = async (req, res) => {

    try {
        
        const currAcYear = await currentAcademicYear();
        const {
            applicationStatus,
            sclrType,
            tutorVerification,
            courseType,
            year,
            gender,
            religion,
            stream,
            specialCategories,
            search,
        } = req.query;

        const query = { academicYear: currAcYear };

        if (applicationStatus && applicationStatus !== "all") {
            query.applicationStatus = Number(applicationStatus);
        }

        if (sclrType && sclrType !== "all") {
            query.sclrType = sclrType;
        }

        if (tutorVerification && tutorVerification !== "all") {
            query.tutorVerification = Number(tutorVerification);
        }

        if (courseType && courseType !== "all") {
            query.graduate = { $regex: `^${escapeRegex(courseType)}$`, $options: "i" };
        }

        if (year && year !== "all") {
            const semestersByYear = {
                I: ["I", "II"],
                II: ["III", "IV"],
                III: ["V", "VI"],
            };
            const semesters = semestersByYear[year] || [];
            if (semesters.length > 0) {
                query.semester = { $in: semesters };
            }
        }

        if (religion && religion !== "all") {
            if (String(religion).trim() === "Muslims") {
                query.religion = { $regex: "^Muslim$", $options: "i" };
            } else if (String(religion).trim() === "Non-Muslims") {
                query.religion = { $not: /^Muslim$/i };
            }
        }

        const categoryFilters = [];
        if (gender && gender !== "all") {
            const normalizedGender = String(gender).trim().toLowerCase();
            const categories = normalizedGender === "women"
                ? ["Aided", "SFW"]
                : ["Aided", "SFM"];
            categoryFilters.push({ category: { $in: categories } });
        }

        if (stream && stream !== "all") {
            categoryFilters.push({ category: stream });
        }

        if (categoryFilters.length === 1) {
            Object.assign(query, categoryFilters[0]);
        } else if (categoryFilters.length > 1) {
            query.$and = categoryFilters;
        }

        if (specialCategories) {
            const selectedCategories = String(specialCategories)
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean);

            if (selectedCategories.length > 0) {
                query.specialCategory = { $in: selectedCategories };
            }
        }

        if (search && search.trim()) {
            const normalizedSearch = search.trim();
            const searchRegex = new RegExp(escapeRegex(normalizedSearch), "i");
            query.$or = [
                { name: searchRegex },
                { registerNo: searchRegex },
                { department: searchRegex },
            ];
        }

        // Fetch all applications without pagination
        const applications = await ApplicationModel.find(query)
            .sort({ applicationStatus: 1, createdAt: -1 })
            .lean();

        const combinedData = await Promise.all(
            applications.map(async (apln) => {
                const student = await StudentModel.findOne({ registerNo: apln.registerNo }).lean();
                return {
                    ...apln,
                    applicationId: apln._id,
                    studentId: student?._id || null,
                    ...(student || {}),
                };
            })
        );

        return res.json({
            data: combinedData,
            totalItems: combinedData.length,
        });

    } catch (error) {
        console.error("Error fetching students for admin application : ", error);
        return res.status(500).json({
            success: false,
            message: "Server error while fetching students and applications.",
        });
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

// Fetch donars for Admin Sclr Admisnistration

const fetchDonors = async (req, res) => {

    try {
        const currAcYear = await currentAcademicYear();
        const donors = await FundModel.find({ academicYear: currAcYear });
        return res.json({ donors });
    } catch (error) {
        console.error("Error fetching donars for admin application : ", error);
        return res.status(500).json({
            success: false,
            message: "Server error while fetching donars for applications.",
        })
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

// Distribute scholarships to students

const sclrDistributions = async (req, res) => {

    try {

        const { scholarships } = req.body;
        const academicYear = await currentAcademicYear();

        if (!scholarships || scholarships.length === 0) { return res.status(400).json({ message: "No scholarships provided." }) }

        const validDocs = [];

        for (const s of scholarships) {

            const donor = await FundModel.findOne({ donorId: s.donorId, academicYear });
            if (!donor) {
                console.warn(`Donor not found : ${s.donorId} (${s.donorName})`);
                continue;
            }
            const amt = parseFloat(s.amount) || 0;
            if (s.amtType === "generalBal") { donor.generalBal = (donor.generalBal || 0) - amt }
            else if (s.amtType === "zakkathBal") { donor.zakkathBal = (donor.zakkathBal || 0) - amt }
            await donor.save();

            const app = await ApplicationModel.findOne({ _id: s.applicationId });
            if (app) {
                app.applicationStatus = 1;
                app.rejectionReasons = [];
                app.currentYearCreditedAmount = (app.currentYearCreditedAmount || 0) + amt;
                await app.save({ validateBeforeSave: false });
                const student = await StudentModel.findOne({ registerNo: s.registerNo });
                if (student) {
                    student.totalCreditedAmount = (student.totalCreditedAmount || 0) + amt;
                    await student.save();
                } else {
                    console.warn(`Student not found : ${s.registerNo}`);
                }
            } else {
                console.warn(`Application not found for Register No : ${s.registerNo}`);
            }

            if (app) {
                const previousApp = await ApplicationModel.findOne({
                    registerNo: s.registerNo,
                    academicYear: app.academicYear,
                    _id: { $ne: app._id }
                });
                if (previousApp) {
                    previousApp.currentYearCreditedAmount =
                        (previousApp.currentYearCreditedAmount || 0) + amt;
                    await previousApp.save({ validateBeforeSave: false });
                }
            }

            validDocs.push({
                academicYear, sclrType: s.sclrType, registerNo: s.registerNo,
                name: s.name, department: s.department, donorType: s.donorType,
                donorId: s.donorId, donorName: s.donorName, givenAmt: s.amount,
                category: s.category, amtType: s.amtType, graduate: s.graduate,
                semester: s.semester
            })
        }

        if (validDocs.length === 0) {
            return res.status(400).json({ message: "No valid scholarships — all donor IDs were invalid.", })
        }

        const saved = await DistributionModel.insertMany(validDocs);

        res.status(201).json({
            message: "Scholarships distributed successfully & donor balances updated.",
            count: saved.length, data: saved,
        })

    } catch (error) {
        console.error("Error saving scholarships : ", error);
        res.status(500).json({ message: "Server error", error: error.message });
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

// Reject applications for Admin

const rejectApplications = async (req, res) => {

    try {

        const { registerNo, reasons, applicationId } = req.body;
        const academicYear = await currentAcademicYear()

        const updatedApp = await ApplicationModel.findOneAndUpdate(
            { registerNo, academicYear, _id: applicationId },
            {
                $push: { rejectionReasons: { $each: reasons } },
                $set: { applicationStatus: 2 }
            },
            { new: true }
        )

        if (!updatedApp) {
            return res.status(404).json({
                success: false,
                message: "Application not found for the given register number.",
            })
        }

        res.status(200).json({
            success: true, data: updatedApp,
            message: "Application rejected successfully.",
        })

    } catch (error) {
        console.error("Error rejecting application : ", error);
        res.status(500).json({
            success: false,
            message: "Internal server error while rejecting application.",
        })
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

// Fetch students for quick rejection

const quickRejection = async (req, res) => {

    try {

        const academicYear = await currentAcademicYear();
        const applications = await ApplicationModel.find({ applicationStatus: 0, academicYear });

        const combined = await Promise.all(applications.map(async (appl) => {
            const a = appl.toObject();
            const student = await StudentModel.findOne({ registerNo: a.registerNo });
            const s = student ? student.toObject() : {};
            const parentIncome = Number(s.parentAnnualIncome ?? 0);
            const siblingsIncome = Number(s.siblingsIncome ?? 0);
            const combinedIncome = parentIncome + siblingsIncome;
            return {
                ...a, studentId: s._id || null,
                parentAnnualIncome: parentIncome,
                siblingsIncome: siblingsIncome, combinedIncome,
            };
        }));

        return res.status(200).json({ application: combined });

    } catch (e) {
        console.error("Error in Quick Rejection: ", e.message || "Error in Quick Rejection: ", e);
        return res.status(500).json({ success: false, message: 'Server error fetching quick rejection data.' });
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

// Quick reject applications save

const quickRejectApplications = async (req, res) => {

    try {

        const { applications } = req.body;
        const academicYear = await currentAcademicYear();

        if (!applications || !Array.isArray(applications) || applications.length === 0) {
            return res.status(400).json({ success: false, message: 'No applications provided for rejection.' });
        }

        const results = [];

        for (const appData of applications) {

            const { registerNo, reasons, applicationId } = appData;

            if (!registerNo || !reasons || !Array.isArray(reasons)) {
                results.push({
                    registerNo: registerNo || '?', success: false,
                    message: 'Missing registerNo or reasons.'
                });
                continue;
            }

            try {
                const updatedApp = await ApplicationModel.findOneAndUpdate(
                    { registerNo, academicYear, _id: applicationId },
                    {
                        $push: { rejectionReasons: { $each: reasons } },
                        $set: { applicationStatus: 2 }
                    },
                    { new: true }
                );

                if (!updatedApp) {
                    results.push({ registerNo, success: false, message: 'Application not found.' });
                } else {
                    results.push({ registerNo, success: true, message: 'Rejected successfully.', data: updatedApp });
                }
            } catch (err) {
                results.push({ registerNo, success: false, message: err.message });
            }
        }

        const succeeded = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;

        return res.status(200).json({
            success: true, results,
            message: `Processed ${applications.length} applications. Succeeded: ${succeeded}, Failed: ${failed}.`,
        });

    } catch (e) {
        console.error('Error in quick reject application save :', e);
        return res.status(500).json({ success: false, message: 'Server error during bulk rejection.' });
    }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------

module.exports = { fetchStudents, fetchDonors, sclrDistributions, rejectApplications, quickRejection, quickRejectApplications, uploadSclrTestScores }