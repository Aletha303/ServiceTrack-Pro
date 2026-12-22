
const STORAGE_KEY = "servicetrackpro_jobs";

let jobs = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

function saveJobs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
}

function addJob(data) {
  if (!data.jobNumber || !data.jobType) {
    throw new Error("Job number and job type are required.");
  }

  const job = {
    id: crypto.randomUUID(),
    jobNumber: data.jobNumber,
    employer: data.employer || "VSI - Dean Carbajal",
    jobType: data.jobType,
    caseNumber: data.caseNumber || "",
    dateAssigned: data.dateAssigned || new Date().toISOString(),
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

  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Please select an image.");
  }

  const imageData = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  let location = null;

  if (navigator.geolocation) {
    location = await new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        position => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }),
        () => resolve(null)
      );
    });
  }

  job.evidence.push({
    id: crypto.randomUUID(),
    category: category || "General Documentation",
    description: description || "",
    fileName: file.name,
    imageData,
    capturedAt: new Date().toISOString(),
    location,
    originalFile: true
  });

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
    summary.expected += job.expectedPay;
    summary.paid += job.amountPaid;
    summary.owed += job.expectedPay - job.amountPaid;
    return summary;
  }, { expected: 0, paid: 0, owed: 0 });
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

window.ServiceTrackPro = {
  addJob,
  addActivity,
  addEvidence,
  recordPayment,
  getPaymentSummary,
  getWeeklyTotals,
  getAllJobs
};
