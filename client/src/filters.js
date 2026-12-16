export const emptyFilters = { query: '', type: '', stage: '', status: '' }

export function filterApplications(
  applications,
  { query, type, stage, status },
) {
  const search = query.trim().toLowerCase()
  return applications.filter(
    (application) =>
      (application.company.toLowerCase().includes(search) ||
        application.role.toLowerCase().includes(search)) &&
      (!type || application.type === type) &&
      (!stage || application.stage === stage) &&
      (!status || application.status === status),
  )
}
