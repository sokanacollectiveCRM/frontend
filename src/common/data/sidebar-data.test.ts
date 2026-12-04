import { getVisibleSidebarSections } from '@/common/data/sidebar-data';
import { describe, expect, it } from 'vitest';

function flattenTitles(
  labels: ReturnType<typeof getVisibleSidebarSections>
): string[] {
  return labels.flatMap((section) => section.items.map((item) => item.title));
}

describe('getVisibleSidebarSections', () => {
  it('shows minimal billing navigation for billing-only users', () => {
    const sections = getVisibleSidebarSections({
      isAdmin: false,
      isDoula: false,
      isClient: false,
      isBillingOnly: true,
    });

    expect(sections).toHaveLength(1);
    expect(sections[0]?.label).toBe('Billing');
    expect(flattenTitles(sections)).toEqual([
      'Payment Schedules',
      'Signed Contracts',
      'Medicaid Credentialing',
    ]);
  });

  it('keeps admin CRM navigation intact', () => {
    const titles = flattenTitles(
      getVisibleSidebarSections({
        isAdmin: true,
        isDoula: false,
        isClient: false,
        isBillingOnly: false,
      })
    );

    expect(titles).toContain('Dashboard');
    expect(titles).toContain('Leads');
    expect(titles).toContain('Customers');
    expect(titles).toContain('Team');
    expect(titles).toContain('Doulas');
    expect(titles).toContain('Payments');
    expect(titles).toContain('Invoices');
    expect(titles).toContain('Demographics');
    expect(titles).toContain('Payment Schedules');
    expect(titles).toContain('Signed Contracts');
    expect(titles).toContain('Contract Templates');

    const templatesItem = getVisibleSidebarSections({
      isAdmin: true,
      isDoula: false,
      isClient: false,
      isBillingOnly: false,
    })
      .flatMap((s) => s.items)
      .find((i) => i.title === 'Contract Templates');
    expect(templatesItem?.url).toBe('/contracts');
  });
});

it('keeps document management inside the doula profile steps', () => {
  const titles = flattenTitles(
    getVisibleSidebarSections({
      isAdmin: false,
      isDoula: true,
      isClient: false,
      isBillingOnly: false,
    })
  );
  expect(titles).toContain('Profile');
  expect(titles).not.toContain('Documents');
});
it('limits HR navigation to the doula directory', () => {
  expect(
    flattenTitles(
      getVisibleSidebarSections({
        isAdmin: false,
        isDoula: false,
        isClient: false,
        isBillingOnly: false,
        isHr: true,
      })
    )
  ).toEqual(['Doula directory']);
});
