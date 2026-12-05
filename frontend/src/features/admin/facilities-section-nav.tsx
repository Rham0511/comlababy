import { Boxes, CircleCheck, PackagePlus, UserRound } from 'lucide-react'
import './facilities-section-nav.css'
import './facilities-shared.css'

type FacilitiesSection = 'inventory' | 'assignment' | 'availability' | 'borrowed'

const sections: { id: FacilitiesSection; href: string; label: string; icon: typeof Boxes }[] = [
  { id: 'inventory', href: '/page/facilities', label: 'Inventory', icon: Boxes },
  { id: 'assignment', href: '/equipment-assignment', label: 'Assignment', icon: UserRound },
  { id: 'availability', href: '/admin/equipment-availability', label: 'Availability', icon: CircleCheck },
  { id: 'borrowed', href: '/admin/borrow-equipment', label: 'Borrowed', icon: PackagePlus },
]

function FacilitiesSectionNav({ active }: { active: FacilitiesSection }) {
  return (
    <nav aria-label="Facilities sections" className="facilities-section-nav">
      {sections.map((section) => {
        const Icon = section.icon
        const isActive = section.id === active
        return (
          <a
            aria-current={isActive ? 'page' : undefined}
            className={isActive ? 'is-active' : undefined}
            href={section.href}
            key={section.id}
          >
            <Icon aria-hidden="true" size={15} />
            {section.label}
          </a>
        )
      })}
    </nav>
  )
}

export default FacilitiesSectionNav
