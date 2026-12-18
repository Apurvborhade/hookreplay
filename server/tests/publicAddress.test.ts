import { describe, expect, it } from 'vitest';
import { isPublicAddress } from '../src/utils/publicAddress.js';

describe('isPublicAddress', () => {
  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '172.15.255.255', // just below 172.16.0.0/12
    '172.32.0.0', // just above it
    '100.128.0.0',
    '2606:4700:4700::1111',
  ])('allows %s', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '127.0.0.1',
    '127.255.255.255',
    '169.254.169.254', // cloud metadata
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '::ffff:127.0.0.1', // IPv4-mapped
    '::ffff:7f00:1',
    '64:ff9b::7f00:1', // NAT64 for 127.0.0.1
    '2002:7f00:1::', // 6to4 for 127.0.0.1
    '2001:db8::1',
    '2001::1', // Teredo
    'example.com',
    '',
  ])('rejects %s', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});
