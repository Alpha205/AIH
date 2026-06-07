import { useRef } from 'react'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'

interface PravalLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showText?: boolean
  darkBg?: boolean
}

function PravalLogo({ size = 'md' }: PravalLogoProps) {
  const { user } = useAuthStore()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isAdmin = user?.role === 'admin'

  const sizes = {
    sm: { height: 88 },
    md: { height: 112 },
    lg: { height: 144 },
  }

  const s = sizes[size]

  const handleLogoClick = () => {
    if (isAdmin && fileInputRef.current) {
      fileInputRef.current.click()
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file')
      return
    }

    // Convert to data URL and store in localStorage
    const reader = new FileReader()
    reader.onload = () => {
      localStorage.setItem('praval_custom_logo', reader.result as string)
      toast.success('Logo updated! Refresh to see changes everywhere.')
      window.location.reload()
    }
    reader.readAsDataURL(file)
  }

  // Check for custom logo in localStorage
  const customLogo = localStorage.getItem('praval_custom_logo')
  const logoSrc = customLogo || '/praval-logo.png'

  return (
    <div className="flex items-center justify-center relative group">
      <img
        src={logoSrc}
        alt="Praval"
        style={{ height: `${s.height}px` }}
        className={`object-contain ${isAdmin ? 'cursor-pointer hover:opacity-80 transition' : ''}`}
        onClick={handleLogoClick}
      />
      {isAdmin && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition pointer-events-none">
            <span className="bg-black/60 text-white text-xs px-2 py-1 rounded">Click to change</span>
          </div>
        </>
      )}
    </div>
  )
}

export default PravalLogo
