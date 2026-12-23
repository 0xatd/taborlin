import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatSubdomainLabel,
  hostnamesFromDnsRecords,
  isDiscoverableWebSubdomain,
  mergeAnnexRooms,
  roomsFromHostnames,
} from '../src/app/blueprint/annex-dns.ts';

test('the annex DNS filter keeps active web subdomains and drops infrastructure names', () => {
  const hosts = hostnamesFromDnsRecords([
    { type: 'A', name: 'taborlin.co' },
    { type: 'CNAME', name: 'www.taborlin.co' },
    { type: 'CNAME', name: '*.taborlin.co' },
    { type: 'TXT', name: 'akash.taborlin.co' },
    { type: 'MX', name: 'taborlin.co' },
    { type: 'CNAME', name: 'akash.taborlin.co' },
    { type: 'A', name: 'AKASH.taborlin.co.' },
    { type: 'AAAA', name: 'weather-map.taborlin.co' },
    { type: 'CNAME', name: 'orpg' },
    { type: 'CNAME', name: '_dmarc.taborlin.co' },
    { type: 'CNAME', name: 'mail.taborlin.co' },
    { type: 'A', name: 'smtp.taborlin.co' },
    { type: 'CNAME', name: 'autodiscover.taborlin.co' },
    { type: 'CNAME', name: 'status.example.com' },
  ]);

  assert.deepEqual(hosts, ['akash.taborlin.co', 'orpg.taborlin.co', 'weather-map.taborlin.co']);
  assert.equal(isDiscoverableWebSubdomain('akash.taborlin.co'), true);
  assert.equal(isDiscoverableWebSubdomain('www.taborlin.co'), false);
  assert.equal(formatSubdomainLabel('weather-map.taborlin.co'), 'Weather Map');
});

test('discovered annex hosts merge with the static metadata map', () => {
  const discovered = roomsFromHostnames(['akash.taborlin.co', 'weather-map.taborlin.co'], {
    'akash.taborlin.co': { name: 'Akash' },
  });
  const merged = mergeAnnexRooms(discovered, [
    { href: 'https://akash.taborlin.co', name: 'Akash', route: 'akash.taborlin.co' },
  ]);

  assert.deepEqual(merged, [
    { href: 'https://akash.taborlin.co', name: 'Akash', route: 'akash.taborlin.co' },
    { href: 'https://weather-map.taborlin.co', name: 'Weather Map', route: 'weather-map.taborlin.co' },
  ]);
});
