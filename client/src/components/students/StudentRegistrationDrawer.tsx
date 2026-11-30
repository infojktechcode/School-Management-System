import { useState, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Calendar, User, Phone, Building2 } from 'lucide-react';
import { api } from '@/lib/axios';
import { CreateStudentDto, Gender, Campus } from '@school-mgmt/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from '@/components/ui/drawer';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

interface StudentRegistrationDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function StudentRegistrationDrawer({ open, onOpenChange, onSuccess }: StudentRegistrationDrawerProps) {
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [isLoadingCampuses, setIsLoadingCampuses] = useState(false);

  interface RegistrationFormData {
  admissionNumber: string;
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  gender: Gender;
  photoUrl: string;
  medicalNotes: string;
  campusId: string;
}

const [formData, setFormData] = useState<RegistrationFormData>({
    admissionNumber: '',
    firstName: '',
    middleName: '',
    lastName: '',
    dateOfBirth: '',
    gender: Gender.MALE,
    photoUrl: '',
    medicalNotes: '',
    campusId: '',
  });

  const [errors, setErrors] = useState<Partial<RegistrationFormData>>({});

  const createMutation = useMutation({
    mutationFn: (data: CreateStudentDto) => api.post('/students', data),
    onSuccess: () => {
      toast.success('Student registered successfully');
      onSuccess();
      onOpenChange(false);
      resetForm();
    },
    onError: (error: any) => {
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else {
        toast.error(error.response?.data?.message || 'Failed to register student');
      }
    },
  });

  const resetForm = () => {
    setFormData({
      admissionNumber: '',
      firstName: '',
      middleName: '',
      lastName: '',
      dateOfBirth: '',
      gender: Gender.MALE,
      photoUrl: '',
      medicalNotes: '',
      campusId: '',
    });
    setErrors({});
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    createMutation.mutate(formData);
  };

  const handleChange = (field: keyof CreateStudentDto, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const fetchCampuses = async (signal?: AbortSignal) => {
    setIsLoadingCampuses(true);
    try {
      const response = await api.get('/schools/campuses', { signal });
      if (signal?.aborted) return;
      setCampuses(response.data);
    } catch (err) {
      if (signal?.aborted) return;
      console.error('Failed to fetch campuses:', err);
    } finally {
      if (!signal?.aborted) setIsLoadingCampuses(false);
    }
  };

  useEffect(() => {
    if (open && !isLoadingCampuses && campuses.length === 0) {
      const controller = new AbortController();
      void fetchCampuses(controller.signal);
      return () => controller.abort();
    }
  }, [open, isLoadingCampuses, campuses.length]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="w-full sm:max-w-2xl lg:max-w-3xl">
        <form onSubmit={handleSubmit}>
          <DrawerHeader>
            <DrawerTitle className="flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Register New Student
            </DrawerTitle>
            <DrawerDescription>
              Enter the student's information. All fields marked with * are required.
            </DrawerDescription>
          </DrawerHeader>

          <DrawerContent className="max-h-[calc(100vh-4rem)] overflow-y-auto p-6 space-y-6">
            {/* Personal Information */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <User className="w-5 h-5" />
                  Personal Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="admissionNumber">Admission Number *</Label>
                    <Input
                      id="admissionNumber"
                      value={formData.admissionNumber}
                      onChange={(e) => handleChange('admissionNumber', e.target.value.toUpperCase())}
                      placeholder="e.g., ADM-2024-001"
                      aria-invalid={!!errors.admissionNumber}
                    />
                    {errors.admissionNumber && <p className="text-sm text-red-600">{errors.admissionNumber[0]}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date of Birth *</Label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <Input
                        id="dateOfBirth"
                        type="date"
                        value={formData.dateOfBirth}
                        onChange={(e) => handleChange('dateOfBirth', e.target.value)}
                        className="pl-10"
                        aria-invalid={!!errors.dateOfBirth}
                      />
                    </div>
                    {errors.dateOfBirth && <p className="text-sm text-red-600">{errors.dateOfBirth[0]}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name *</Label>
                    <Input
                      id="firstName"
                      value={formData.firstName}
                      onChange={(e) => handleChange('firstName', e.target.value)}
                      placeholder="John"
                      aria-invalid={!!errors.firstName}
                    />
                    {errors.firstName && <p className="text-sm text-red-600">{errors.firstName[0]}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="middleName">Middle Name</Label>
                    <Input
                      id="middleName"
                      value={formData.middleName}
                      onChange={(e) => handleChange('middleName', e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name *</Label>
                    <Input
                      id="lastName"
                      value={formData.lastName}
                      onChange={(e) => handleChange('lastName', e.target.value)}
                      placeholder="Smith"
                      aria-invalid={!!errors.lastName}
                    />
                    {errors.lastName && <p className="text-sm text-red-600">{errors.lastName[0]}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender *</Label>
                    <Select
                      value={formData.gender}
                      onValueChange={(v) => handleChange('gender', v as Gender)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select gender" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={Gender.MALE}>Male</SelectItem>
                        <SelectItem value={Gender.FEMALE}>Female</SelectItem>
                        <SelectItem value={Gender.OTHER}>Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Contact & Medical */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Phone className="w-5 h-5" />
                  Contact & Medical Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="photoUrl">Photo URL</Label>
                    <Input
                      id="photoUrl"
                      value={formData.photoUrl}
                      onChange={(e) => handleChange('photoUrl', e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="medicalNotes">Medical Notes</Label>
                    <textarea
                      id="medicalNotes"
                      value={formData.medicalNotes}
                      onChange={(e) => handleChange('medicalNotes', e.target.value)}
                      placeholder="Any allergies, conditions, or medications..."
                      className="w-full min-h-[80px] p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                      rows={3}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Campus Assignment */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Building2 className="w-5 h-5" />
                  Campus Assignment
                </h3>
                <div className="space-y-2">
                  <Label htmlFor="campusId">Campus</Label>
                  <Select
                    value={formData.campusId}
                    onValueChange={(v) => handleChange('campusId', v || '')}
                    disabled={isLoadingCampuses}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={isLoadingCampuses ? 'Loading campuses...' : 'Select campus (optional)'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">No campus assigned</SelectItem>
                      {campuses.map((campus) => (
                        <SelectItem key={campus.id} value={campus.id}>
                          {campus.name} ({campus.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          </DrawerContent>

          <DrawerFooter className="border-t border-gray-200 p-4">
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Registering...' : 'Register Student'}
              </Button>
            </div>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}