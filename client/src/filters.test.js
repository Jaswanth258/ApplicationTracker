import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyFilters, filterApplications } from './filters.js'

const applications = [
  {
    id: '1',
    company: 'Frigga Cloud',
    role: 'Developer',
    type: 'Internship',
    stage: 'Assessment',
    status: 'In progress',
  },
  {
    id: '2',
    company: 'Frigga Labs',
    role: 'QA Engineer',
    type: 'Job',
    stage: 'Interview',
    status: 'Rejected',
  },
  {
    id: '3',
    company: 'Example',
    role: 'QA Intern',
    type: 'Internship',
    stage: 'Interview',
    status: 'In progress',
  },
]

test('search matches company or role and ignores case and surrounding space', () => {
  assert.deepEqual(
    filterApplications(applications, { ...emptyFilters, query: '  FRIGGA ' }),
    applications.slice(0, 2),
  )
  assert.deepEqual(
    filterApplications(applications, { ...emptyFilters, query: 'qa intern' }),
    [applications[2]],
  )
})

test('all filters combine and an updated application can drop out of the results', () => {
  const active = {
    query: 'frigg',
    type: 'Internship',
    stage: 'Assessment',
    status: 'In progress',
  }
  assert.deepEqual(filterApplications(applications, active), [applications[0]])
  const updated = [
    { ...applications[0], stage: 'Interview' },
    ...applications.slice(1),
  ]
  assert.deepEqual(filterApplications(updated, active), [])
  assert.deepEqual(filterApplications(updated, emptyFilters), updated)
})
