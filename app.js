
const STORAGE_KEY = "servicetrackpro_jobs";
const PRINT_RATE_KEY = "servicetrackpro_print_rate";
const PRINT_RATE_PER_PAGE = 0.12;
const EVIDENCE_DATABASE = "servicetrackpro_evidence";
const EVIDENCE_STORE = "photos";
const MAX_EVIDENCE_PHOTOS = 3;

let jobs;
let defaultPrintRatePerPage = PRINT_RATE_PER_PAGE;

try {
  const storedJobs = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  jobs = Array.isArray(storedJobs) ? storedJobs : [];
  const storedPrintRate = Number(localStorage.getItem(PRINT_RATE_KEY));
  if (localStorage.getItem(PRINT_RATE_KEY) !== null
    && Number.isFinite(storedPrintRate)
    && storedPrintRate >= 0) {
    defaultPrintRatePerPage = storedPrintRate;
  }
} catch (error) {
  jobs = [];
}

jobs.forEach(job => {
  if (job.printRatePerPage === undefined) {
    job.printRatePerPage = PRINT_RATE_PER_PAGE;
  }
});

function saveJobs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
}

function openEvidenceDatabase() {
  if (!window.indexedDB) {
    return Promise.reject(new Error("This browser does not support saving photos."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(EVIDENCE_DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(EVIDENCE_STORE)) {
        request.result.createObjectStore(EVIDENCE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open photo storage."));
  });
}

async function saveEvidencePhoto(id, file) {
  const database = await openEvidenceDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(EVIDENCE_STORE, "readwrite");
    transaction.objectStore(EVIDENCE_STORE).put({ id, file });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not save the photo."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Photo saving was interrupted."));
    };
  });
}

async function getEvidencePhoto(id) {
  const database = await openEvidenceDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(EVIDENCE_STORE, "readonly");
    const request = transaction.objectStore(EVIDENCE_STORE).get(id);
    request.onsuccess = () => {
      database.close();
      resolve(request.result?.file || null);
    };
    request.onerror = () => {
      database.close();
      reject(request.error || new Error("Could not load the saved photo."));
    };
  });
}

async function deleteEvidencePhoto(id) {
  const database = await openEvidenceDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(EVIDENCE_STORE, "readwrite");
    transaction.objectStore(EVIDENCE_STORE).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error("Could not delete the saved photo."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error("Photo deletion was interrupted."));
    };
  });
}

function addJob(data) {
  if (!data.jobNumber || !data.jobType) {
    throw new Error("Job number and job type are required.");
  }

  const printRatePerPage = Number(data.printRatePerPage ?? defaultPrintRatePerPage);
  if (!Number.isFinite(printRatePerPage) || printRatePerPage < 0) {
    throw new Error("Print rate must be zero or a positive amount.");
  }

  const job = {
    id: crypto.randomUUID(),
    jobNumber: data.jobNumber,
    employer: data.employer || "VSI - Dean Carbajal",
    jobType: data.jobType,
    caseNumber: data.caseNumber || "",
    dateAssigned: data.dateAssigned || new Date().toISOString(),
    pagesPrinted: Number(data.pagesPrinted || 0),
    printRatePerPage,
    expectedPay: Number(data.expectedPay || 0),
    amountPaid: Number(data.amountPaid || 0),
    status: "Open",
    activities: [],
    evidence: [],
    notes: data.notes || ""
  };

  jobs.push(job);
  saveJobs();
  return job;
}

function addActivity(jobId, activity) {
  const job = jobs.find(item => item.id === jobId);
  if (!job) throw new Error("Job not found.");

  job.activities.push({
    id: crypto.randomUUID(),
    description: activity.description,
    date: new Date().toISOString(),
    pagesPrinted: Number(activity.pagesPrinted || 0),
    mileage: Number(activity.mileage || 0),
    amountEarned: Number(activity.amountEarned || 0)
  });

  saveJobs();
  return job;
}

async function addEvidence(jobId, file, description, category) {
  const job = jobs.find(item => item.id === jobId);
  if (!job) throw new Error("Job not found.");

  const jobEvidence = job.evidence || (job.evidence = []);
  if (jobEvidence.length >= MAX_EVIDENCE_PHOTOS) {
    throw new Error("Each job can have up to 3 proof photos.");
  }

  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Please select an image.");
  }

  const capturedAt = new Date().toISOString();
  let location = null;

  if (navigator.geolocation) {
    location = await new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        position => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  const evidence = {
    id: crypto.randomUUID(),
    category: category || "General Documentation",
    description: description || "",
    fileName: file.name,
    capturedAt,
    location,
    originalFile: true
  };

  await saveEvidencePhoto(evidence.id, file);
  jobEvidence.push(evidence);
  try {
    saveJobs();
  } catch (error) {
    jobEvidence.pop();
    await deleteEvidencePhoto(evidence.id);
    throw error;
  }
  return job;
}

async function removeEvidence(jobId, evidenceId) {
  const job = jobs.find(item => item.id === jobId);
  if (!job) throw new Error("Job not found.");

  const evidenceIndex = (job.evidence || []).findIndex(item => item.id === evidenceId);
  if (evidenceIndex === -1) throw new Error("Proof photo not found.");

  const evidence = job.evidence[evidenceIndex];
  if (!evidence.imageData) await deleteEvidencePhoto(evidence.id);

  job.evidence.splice(evidenceIndex, 1);
  saveJobs();
  return job;
}

function recordPayment(jobId, amount) {
  const job = jobs.find(item => item.id === jobId);
  if (!job) throw new Error("Job not found.");

  job.amountPaid += Number(amount);
  saveJobs();
  return job;
}

function getPaymentSummary() {
  return jobs.reduce((summary, job) => {
    summary.expected += getExpectedCompensation(job);
    summary.paid += job.amountPaid;
    summary.owed += getExpectedCompensation(job) - job.amountPaid;
    return summary;
  }, { expected: 0, paid: 0, owed: 0 });
}

function getPrintCompensation(job) {
  return Number(job.pagesPrinted || 0) * getPrintRate(job);
}

function getPrintRate(job) {
  return Number(job.printRatePerPage ?? PRINT_RATE_PER_PAGE);
}

function getExpectedCompensation(job) {
  return Number(job.expectedPay || 0) + getPrintCompensation(job);
}

function setDefaultPrintRatePerPage(rate) {
  const newRate = Number(rate);
  if (!Number.isFinite(newRate) || newRate < 0) {
    throw new Error("Print rate must be zero or a positive amount.");
  }

  localStorage.setItem(PRINT_RATE_KEY, String(newRate));
  defaultPrintRatePerPage = newRate;
  return defaultPrintRatePerPage;
}

function getWeeklyTotals() {
  return jobs.reduce((totals, job) => {
    totals.jobs++;
    totals.pagesPrinted += job.activities.reduce(
      (sum, activity) => sum + activity.pagesPrinted, 0
    );
    return totals;
  }, { jobs: 0, pagesPrinted: 0 });
}

function getAllJobs() {
  return jobs;
}

async function deleteJob(jobId) {
  const index = jobs.findIndex(item => item.id === jobId);
  if (index === -1) throw new Error("Job not found.");

  const job = jobs[index];
  for (const evidence of job.evidence || []) {
    if (!evidence.imageData) await deleteEvidencePhoto(evidence.id);
  }

  const [deletedJob] = jobs.splice(index, 1);
  saveJobs();
  return deletedJob;
}

function setJobArchived(jobId, archived, datePaid) {
  const job = jobs.find(item => item.id === jobId);
  if (!job) throw new Error("Job not found.");

  job.archived = archived;
  if (archived) job.datePaid = datePaid || "";
  saveJobs();
  return job;
}

window.ServiceTrackPro = {
  addJob,
  addActivity,
  addEvidence,
  removeEvidence,
  recordPayment,
  getPaymentSummary,
  getWeeklyTotals,
  getAllJobs,
  getEvidencePhoto,
  maxEvidencePhotos: MAX_EVIDENCE_PHOTOS,
  getPrintCompensation,
  getPrintRate,
  getExpectedCompensation,
  getDefaultPrintRatePerPage: () => defaultPrintRatePerPage,
  setDefaultPrintRatePerPage,
  deleteJob,
  archiveJob: (jobId, datePaid) => setJobArchived(jobId, true, datePaid),
  restoreJob: jobId => setJobArchived(jobId, false)
};
