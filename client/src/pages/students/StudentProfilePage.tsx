import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, User, Calendar, Phone, Mail, Shield, GraduationCap, Users, HeartPulse, FileText, Plus, Edit, Trash2, AlertCircle, ArrowUpRight, ArrowRightLeft } from 'lucide-react';
import { api } from '@/lib/axios';
import { Student, StudentStatus, Gender, Guardian, ClassLevel, Stream, AcademicYear, Term, EnrollmentStatus, PromoteStudentDto, TransferStudentDto } from '@school-mgmt/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { GuardianLinkDrawer } from '@/components/students/GuardianLinkDrawer';

const statusColors: Record<StudentStatus, string> = {
  ACTIVE: 'bg-green-100 text-green-800',
  GRADUATED: 'bg-blue-100 text-blue-800',
  TRANSFERRED: 'bg-purple-100 text-purple-800',
  SUSPENDED: 'bg-yellow-100 text-yellow-800',
  WITHDRAWN: 'bg-red-100 text-red-800',
};

const statusIcons: Record<StudentStatus, React.ReactNode> = {
  ACTIVE: <CheckCircle className="w-4 h-4" />,
  GRADUATED: <GraduationCap className="w-4 h-4" />,
  TRANSFERRED: <Users className="w-4 h-4" />,
  SUSPENDED: <Clock className="w-4 h-4" />,
  WITHDRAWN: <XCircle className="w-4 h-4" />,
};

const genderColors: Record<Gender, string> = {
  MALE: 'bg-blue-100 text-blue-800',
  FEMALE: 'bg-pink-100 text-pink-800',
  OTHER: 'bg-gray-100 text-gray-800',
};

import { CheckCircle, Clock, XCircle } from 'lucide-react';

export function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [guardianLinkDrawerOpen, setGuardianLinkDrawerOpen] = useState(false);
  const [selectedGuardian, setSelectedGuardian] = useState<Guardian | null>(null);

  const { data: student, isLoading, error } = useQuery({
    queryKey: ['student', id],
    queryFn: () => api.get(`/students/${id}`).then(res => res.data),
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Student>) => api.patch(`/students/${id}`, data).then(res => res.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', id] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      toast.success('Student updated');
      setEditDrawerOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to update student'),
  });

  const statusMutation = useMutation({
    mutationFn: (status: StudentStatus) => api.patch(`/students/${id}/status`, { status }).then(res => res.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', id] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      toast.success('Status updated');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to update status'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/students/${id}`).then(res => res.data),
    onSuccess: () => {
      toast.success('Student deleted');
      navigate('/students');
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to delete student'),
  });

  // Promote student mutation
  const promoteMutation = useMutation({
    mutationFn: (data: PromoteStudentDto) => api.post('/enrollments/promote', data).then(res => res.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', id] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      toast.success('Student promoted successfully');
      setPromoteDrawerOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to promote student'),
  });

  // Transfer student mutation
  const transferMutation = useMutation({
    mutationFn: (data: TransferStudentDto) => api.post('/enrollments/transfer', data).then(res => res.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student', id] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      toast.success('Student transferred successfully');
      setTransferDrawerOpen(false);
    },
    onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to transfer student'),
  });

  // Promote/Transfer drawers state
  const [promoteDrawerOpen, setPromoteDrawerOpen] = useState(false);
  const [transferDrawerOpen, setTransferDrawerOpen] = useState(false);
  const [promoteFormData, setPromoteFormData] = useState<Partial<PromoteStudentDto>>({
    studentId: id,
    status: EnrollmentStatus.PROMOTED,
  });
  const [transferFormData, setTransferFormData] = useState<Partial<TransferStudentDto>>({
    studentId: id,
  });

  // Fetch data for promote/transfer forms
  const { data: classLevels } = useQuery({
    queryKey: ['classLevels'],
    queryFn: () => api.get('/academic/class-levels').then(res => res.data),
  });
  const { data: streams } = useQuery({
    queryKey: ['streams'],
    queryFn: () => api.get('/academic/streams').then(res => res.data),
  });
  const { data: academicYears } = useQuery({
    queryKey: ['academicYears'],
    queryFn: () => api.get('/academic/academic-years').then(res => res.data),
  });
  const { data: terms } = useQuery({
    queryKey: ['terms'],
    queryFn: () => api.get('/academic/terms').then(res => res.data),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-gray-900">Student not found</h2>
        <Button onClick={() => navigate('/students')} className="mt-4">Back to Students</Button>
      </div>
    );
  }

  const [formData, setFormData] = useState({
    firstName: student?.firstName || '',
    middleName: student?.middleName || '',
    lastName: student?.lastName || '',
    gender: student?.gender || Gender.MALE,
    dateOfBirth: student?.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',
    photoUrl: student?.photoUrl || '',
    medicalNotes: student?.medicalNotes || '',
  });

  const handleStatusChange = (newStatus: StudentStatus) => {
    statusMutation.mutate(newStatus);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => navigate('/students')}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">
            {student.firstName} {student.middleName ? student.middleName + ' ' : ''}{student.lastName}
          </h1>
          <p className="text-gray-500">Admission No: {student.admissionNumber}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setEditDrawerOpen(true)} disabled={updateMutation.isPending}>
            <Edit className="w-4 h-4 mr-2" />
            Edit
          </Button>
          <Button variant="outline" onClick={() => setGuardianLinkDrawerOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Link Guardian
          </Button>
          <Button variant="destructive" onClick={() => {
            if (confirm('Are you sure you want to delete this student?')) {
              deleteMutation.mutate();
            }
          }} disabled={deleteMutation.isPending}>
            <Trash2 className="w-4 h-4 mr-2" />
            Delete
          </Button>
        </div>
      </div>

      {/* Status & Quick Info */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-primary/10 rounded-lg text-primary">
                <User className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Status</p>
                <Badge variant="secondary" className={cn('text-sm', statusColors[student.status])}>
                  {statusIcons[student.status]}
                  {student.status}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg text-blue-600">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Date of Birth</p>
                <p className="font-medium">{new Date(student.dateOfBirth).toLocaleDateString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-pink-100 rounded-lg text-pink-600">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Gender</p>
                <Badge variant="secondary" className={genderColors[student.gender]}>
                  {student.gender}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg text-purple-600">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Current Class</p>
                <p className="font-medium">
                  {student.classLevel ? student.classLevel.name : 'Not assigned'}
                  {student.stream && ` - ${student.stream.name}`}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="details" className="space-y-4">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="guardians">Guardians</TabsTrigger>
          <TabsTrigger value="enrollments">Enrollment History</TabsTrigger>
          <TabsTrigger value="medical">Medical Records</TabsTrigger>
          <TabsTrigger value="discipline">Discipline</TabsTrigger>
        </TabsList>

        {/* Details Tab */}
        <TabsContent value="details" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5" />
                Personal Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Admission Number</Label>
                  <p className="font-mono text-sm text-gray-700">{student.admissionNumber}</p>
                </div>
                <div className="space-y-1">
                  <Label>Admission Date</Label>
                  <p>{new Date(student.admissionDate).toLocaleDateString()}</p>
                </div>
                <div className="space-y-1">
                  <Label>Campus</Label>
                  <p>{student.campus?.name || 'Not assigned'}</p>
                </div>
                <div className="space-y-1">
                  <Label>Portal Account</Label>
                  <p>{student.user?.email || 'Not linked'}</p>
                </div>
              </div>
              {student.medicalNotes && (
                <div className="space-y-1 border-t pt-4">
                  <Label>Medical Notes</Label>
                  <p className="text-gray-700 bg-gray-50 p-3 rounded">{student.medicalNotes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Phone className="w-5 h-5" />
                Contact Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {student.user?.phone && (
                  <div className="space-y-1 flex items-center gap-2">
                    <Phone className="w-5 h-5 text-gray-400" />
                    <div>
                      <Label>Phone</Label>
                      <p>{student.user.phone}</p>
                    </div>
                  </div>
                )}
                {student.user?.email && (
                  <div className="space-y-1 flex items-center gap-2">
                    <Mail className="w-5 h-5 text-gray-400" />
                    <div>
                      <Label>Email</Label>
                      <p>{student.user.email}</p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Guardians Tab */}
        <TabsContent value="guardians" className="space-y-4">
          <div className="flex items-center justify-between">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Linked Guardians
                </CardTitle>
              </CardHeader>
              <CardContent>
                {student.guardians && student.guardians.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Relationship</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Primary</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {student.guardians.map((sg) => (
                        <TableRow key={sg.guardianId}>
                          <TableCell className="font-medium">{sg.guardian.firstName} {sg.guardian.lastName}</TableCell>
                          <TableCell>
                            <Badge variant="secondary">{sg.guardian.relationship}</Badge>
                          </TableCell>
                          <TableCell>{sg.guardian.phone}</TableCell>
                          <TableCell>{sg.guardian.email || '-'}</TableCell>
                          <TableCell>
                            {sg.isPrimary && (
                              <Badge variant="default" className="bg-primary text-primary-foreground">
                                Primary
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button variant="ghost" size="sm" onClick={() => {
                              setSelectedGuardian(sg.guardian);
                              setGuardianLinkDrawerOpen(true);
                            }}>
                              <Edit className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Users className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                    <p>No guardians linked yet</p>
                    <Button variant="outline" className="mt-4" onClick={() => setGuardianLinkDrawerOpen(true)}>
                      Link Guardian
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Enrollments Tab */}
        <TabsContent value="enrollments" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5" />
                Enrollment History
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setTransferDrawerOpen(true)} disabled={transferMutation.isPending}>
                  <ArrowRightLeft className="w-4 h-4 mr-2" />
                  Transfer
                </Button>
                <Button onClick={() => setPromoteDrawerOpen(true)} disabled={promoteMutation.isPending}>
                  <ArrowUpRight className="w-4 h-4 mr-2" />
                  Promote
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {student.enrollments && student.enrollments.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Academic Year</TableHead>
                      <TableHead>Term</TableHead>
                      <TableHead>Class Level</TableHead>
                      <TableHead>Stream</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Enrolled At</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.enrollments
                      .sort((a, b) => new Date(b.academicYear.startDate).getTime() - new Date(a.academicYear.startDate).getTime())
                      .map((enrollment) => (
                        <TableRow key={enrollment.id}>
                          <TableCell>{enrollment.academicYear.name}</TableCell>
                          <TableCell>{enrollment.term?.name || '-'}</TableCell>
                          <TableCell>{enrollment.classLevel.name}</TableCell>
                          <TableCell>{enrollment.stream?.name || '-'}</TableCell>
                          <TableCell>
                            <Badge variant="secondary" className={statusColors[enrollment.status]}>
                              {enrollment.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{new Date(enrollment.enrolledAt).toLocaleDateString()}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <GraduationCap className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p>No enrollment history</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Medical Records Tab - Placeholder */}
        <TabsContent value="medical" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5" />
                Medical Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12">
                <HeartPulse className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Medical Records Module</h3>
                <p className="text-gray-500 mb-4">
                  This section will display the student's medical visits, medications, allergies, and health records.
                  Medical records are managed separately by the school nurse.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-2xl mx-auto">
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <Label>Visits This Year</Label>
                    <p className="text-3xl font-bold text-gray-900">—</p>
                  </div>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <Label>Active Medications</Label>
                    <p className="text-3xl font-bold text-gray-900">—</p>
                  </div>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <Label>Known Allergies</Label>
                    <p className="text-3xl font-bold text-gray-900">—</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Discipline Tab - Placeholder */}
        <TabsContent value="discipline" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Discipline Records
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12">
                <FileText className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Discipline Records Module</h3>
                <p className="text-gray-500 mb-4">
                  This section will display the student's disciplinary incidents, actions taken, and resolution status.
                  Records are managed by the administration office.
                </p>
                <div className="bg-gray-50 p-4 rounded-lg max-w-md mx-auto">
                  <p className="text-gray-600 text-center">No discipline records found</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Drawer */}
      <Drawer open={editDrawerOpen} onOpenChange={setEditDrawerOpen}>
        <DrawerContent className="w-full sm:max-w-xl">
          <form onSubmit={(e) => { e.preventDefault(); updateMutation.mutate(formData); }}>
            <DrawerHeader>
              <DrawerTitle>Edit Student</DrawerTitle>
              <DrawerDescription>Update the student's information below.</DrawerDescription>
            </DrawerHeader>
            <DrawerContent className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="editFirstName">First Name</Label>
                  <Input
                    id="editFirstName"
                    value={formData.firstName}
                    onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editLastName">Last Name</Label>
                  <Input
                    id="editLastName"
                    value={formData.lastName}
                    onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editMiddleName">Middle Name</Label>
                  <Input
                    id="editMiddleName"
                    value={formData.middleName}
                    onChange={(e) => setFormData(prev => ({ ...prev, middleName: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editGender">Gender</Label>
                  <Select value={formData.gender} onValueChange={(v) => setFormData(prev => ({ ...prev, gender: v as Gender }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={Gender.MALE}>Male</SelectItem>
                      <SelectItem value={Gender.FEMALE}>Female</SelectItem>
                      <SelectItem value={Gender.OTHER}>Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editDOB">Date of Birth</Label>
                  <Input
                    id="editDOB"
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editPhoto">Photo URL</Label>
                  <Input
                    id="editPhoto"
                    value={formData.photoUrl}
                    onChange={(e) => setFormData(prev => ({ ...prev, photoUrl: e.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="editMedical">Medical Notes</Label>
                <textarea
                  id="editMedical"
                  value={formData.medicalNotes}
                  onChange={(e) => setFormData(prev => ({ ...prev, medicalNotes: e.target.value }))}
                  className="w-full min-h-[80px] p-2 border border-gray-300 rounded-md"
                  rows={3}
                />
              </div>
            </DrawerContent>
            <DrawerFooter>
              <Button type="button" variant="outline" onClick={() => setEditDrawerOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>

      {/* Guardian Link Drawer */}
      <GuardianLinkDrawer
        open={guardianLinkDrawerOpen}
        onOpenChange={() => { setGuardianLinkDrawerOpen(false); setSelectedGuardian(null); }}
        studentId={student.id}
        selectedGuardian={selectedGuardian}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['student', id] });
        }}
      />

      {/* Promote Student Drawer */}
      <Drawer open={promoteDrawerOpen} onOpenChange={setPromoteDrawerOpen}>
        <DrawerContent className="w-full sm:max-w-xl">
          <form onSubmit={(e) => { e.preventDefault(); promoteMutation.mutate(promoteFormData as PromoteStudentDto); }}>
            <DrawerHeader>
              <DrawerTitle className="flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-primary" />
                Promote Student
              </DrawerTitle>
              <DrawerDescription>
                Promote the student to the next academic year. This creates a new enrollment record and marks the previous one as promoted.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerContent className="p-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="promoteAcademicYear">New Academic Year *</Label>
                <Select
                  value={promoteFormData.newAcademicYearId || ''}
                  onValueChange={(v) => setPromoteFormData(prev => ({ ...prev, newAcademicYearId: v }))}
                  disabled={promoteMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Select academic year" /></SelectTrigger>
                  <SelectContent>
                    {academicYears?.map((ay: AcademicYear) => (
                      <SelectItem key={ay.id} value={ay.id}>{ay.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="promoteClassLevel">New Class Level *</Label>
                <Select
                  value={promoteFormData.newClassLevelId || ''}
                  onValueChange={(v) => setPromoteFormData(prev => ({ ...prev, newClassLevelId: v, newStreamId: '' }))}
                  disabled={promoteMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Select class level" /></SelectTrigger>
                  <SelectContent>
                    {classLevels?.map((cl: ClassLevel) => (
                      <SelectItem key={cl.id} value={cl.id}>{cl.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="promoteStream">New Stream</Label>
                <Select
                  value={promoteFormData.newStreamId || ''}
                  onValueChange={(v) => setPromoteFormData(prev => ({ ...prev, newStreamId: v || undefined }))}
                  disabled={promoteMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Select stream (optional)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">No stream</SelectItem>
                    {streams?.map((s: Stream) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="promoteTerm">New Term (optional)</Label>
                <Select
                  value={promoteFormData.newTermId || ''}
                  onValueChange={(v) => setPromoteFormData(prev => ({ ...prev, newTermId: v || undefined }))}
                  disabled={promoteMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Select term" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">No term</SelectItem>
                    {terms?.map((t: Term) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </DrawerContent>
            <DrawerFooter>
              <Button type="button" variant="outline" onClick={() => setPromoteDrawerOpen(false)} disabled={promoteMutation.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={promoteMutation.isPending}>
                {promoteMutation.isPending ? 'Promoting...' : 'Promote Student'}
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>

      {/* Transfer Student Drawer */}
      <Drawer open={transferDrawerOpen} onOpenChange={setTransferDrawerOpen}>
        <DrawerContent className="w-full sm:max-w-xl">
          <form onSubmit={(e) => { e.preventDefault(); transferMutation.mutate(transferFormData as TransferStudentDto); }}>
            <DrawerHeader>
              <DrawerTitle className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-primary" />
                Transfer Student
              </DrawerTitle>
              <DrawerDescription>
                Transfer the student to a different class or stream within the current academic year. This creates a new enrollment record with TRANSFERRED status.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerContent className="p-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="transferClassLevel">New Class Level (optional)</Label>
                <Select
                  value={transferFormData.newClassLevelId || ''}
                  onValueChange={(v) => setTransferFormData(prev => ({ ...prev, newClassLevelId: v || undefined, newStreamId: undefined }))}
                  disabled={transferMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Keep current class" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Keep current class</SelectItem>
                    {classLevels?.map((cl: ClassLevel) => (
                      <SelectItem key={cl.id} value={cl.id}>{cl.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transferStream">New Stream (optional)</Label>
                <Select
                  value={transferFormData.newStreamId || ''}
                  onValueChange={(v) => setTransferFormData(prev => ({ ...prev, newStreamId: v || undefined }))}
                  disabled={transferMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Keep current stream" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Keep current stream</SelectItem>
                    {streams?.map((s: Stream) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transferTerm">New Term (optional)</Label>
                <Select
                  value={transferFormData.newTermId || ''}
                  onValueChange={(v) => setTransferFormData(prev => ({ ...prev, newTermId: v || undefined }))}
                  disabled={transferMutation.isPending}
                >
                  <SelectTrigger><SelectValue placeholder="Keep current term" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Keep current term</SelectItem>
                    {terms?.map((t: Term) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </DrawerContent>
            <DrawerFooter>
              <Button type="button" variant="outline" onClick={() => setTransferDrawerOpen(false)} disabled={transferMutation.isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={transferMutation.isPending}>
                {transferMutation.isPending ? 'Transferring...' : 'Transfer Student'}
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}