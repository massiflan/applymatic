import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matcher } from '../src/search.ts'

const roles = ['QA Engineer', 'Software Tester', 'Analista de Testing', 'SDET', 'Analista Power BI', 'PowerBI Developer',
  'Business Intelligence Analyst', 'Tableau Developer', 'Mobile Developer', 'Ejecutivo bilingüe', 'Diseñadora UX', 'Desarrollador C#']
const find = (query, extra = {}) => roles.filter((role) => matcher(query)({ role, company: 'Acme', ...extra }))

test('QA trae todo lo relacionado con testing', () =>
  assert.deepEqual(find('QA'), ['QA Engineer', 'Software Tester', 'Analista de Testing', 'SDET']))
test('BI trae Power BI y similares, no palabras que contienen "bi"', () =>
  assert.deepEqual(find('bi'), ['Analista Power BI', 'PowerBI Developer', 'Business Intelligence Analyst', 'Tableau Developer']))
test('una búsqueda específica no se amplía', () => {
  assert.deepEqual(find('power bi'), ['Analista Power BI', 'PowerBI Developer'])
  assert.deepEqual(find('tableau'), ['Tableau Developer'])
})
test('todas las palabras tienen que coincidir', () => {
  assert.deepEqual(find('qa engineer'), ['QA Engineer'])
  assert.deepEqual(find('testing argentina', { country: 'AR' }).length, 4)
  assert.deepEqual(find('testing argentina', { country: 'ES' }), [])
})
test('ignora mayúsculas y acentos, y encuentra mientras se escribe', () => {
  assert.deepEqual(find('DISEÑADOR'), ['Diseñadora UX'])
  assert.deepEqual(find('mob'), ['Mobile Developer'])
  assert.deepEqual(find('c#'), ['Desarrollador C#'])
  assert.equal(find('  ').length, roles.length)
})
